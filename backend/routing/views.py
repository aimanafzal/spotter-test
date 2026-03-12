from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
import requests
import json
import math

# Using OpenStreetMap Nominatim for Geocoding and OSRM for routing
def geocode(location_name):
    # Free map API for geocoding
    url = f"https://nominatim.openstreetmap.org/search?q={location_name}&format=json&limit=1"
    headers = {'User-Agent': 'FleetLogixApp/1.0'}
    response = requests.get(url, headers=headers)
    if response.status_code == 200 and len(response.json()) > 0:
        data = response.json()[0]
        return float(data['lat']), float(data['lon'])
    return None, None

def calculate_route_osrm(coords):
    # coords is a list of (lat, lng)
    # OSRM expects lng,lat
    coords_str = ";".join([f"{lng},{lat}" for lat, lng in coords])
    url = f"http://router.project-osrm.org/route/v1/driving/{coords_str}?overview=full&geometries=geojson"
    response = requests.get(url)
    if response.status_code == 200:
        data = response.json()
        if data['code'] == 'Ok':
            # returns route and distance in meters, duration in seconds
            route_coords = data['routes'][0]['geometry']['coordinates']
            # OSRM returns lng,lat. Map expects lat, lng
            route_coords = [[lat, lng] for lng, lat in route_coords]
            distance_miles = data['routes'][0]['distance'] * 0.000621371
            duration_hours = data['routes'][0]['duration'] / 3600
            return route_coords, distance_miles, duration_hours
    return [], 0, 0

class RouteAPIView(APIView):
    def post(self, request):
        data = request.data
        current = data.get('currentLocation')
        pickup = data.get('pickupLocation')
        dropoff = data.get('dropoffLocation')
        cycle_used = float(data.get('currentCycleUsed', 0))
        
        # Geocode the 3 locations
        curr_lat, curr_lng = geocode(current)
        pick_lat, pick_lng = geocode(pickup)
        drop_lat, drop_lng = geocode(dropoff)
        
        if not all([curr_lat, pick_lat, drop_lat]):
            return Response({"error": "Could not geocode one or more locations"}, status=status.HTTP_400_BAD_REQUEST)
        
        # OSRM routing from current -> pickup -> dropoff
        # First leg: current to pickup
        leg1_coords, leg1_dist, leg1_dur = calculate_route_osrm([(curr_lat, curr_lng), (pick_lat, pick_lng)])
        # Second leg: pickup to dropoff
        leg2_coords, leg2_dist, leg2_dur = calculate_route_osrm([(pick_lat, pick_lng), (drop_lat, drop_lng)])
        
        full_route = leg1_coords + leg2_coords
        total_dist = leg1_dist + leg2_dist
        
        # We assume 1 hour for pickup and 1 for dropoff (on-duty not driving)
        # FMCSA HOS Rules:
        # 11 hours driving within 14 hour window, 10 hours off between shifts. 30 min break after 8 hours driving.
        
        stops = []
        logs = []
        
        curr_time = 0 # hours relative to start
        drive_time_shift = 0 # driving time in current shift
        on_duty_shift = 0 # on duty time in current shift
        total_cycle = cycle_used
        
        dist_since_fuel = 0
        current_day_log = {
            "points": [{"hour": 0, "status": 3}], # 0=Off Duty, 1=Sleeper, 2=Driving, 3=On Duty
            "lines": []
        }
        
        def push_status(hours_passed, status_index, note=""):
            nonlocal curr_time, current_day_log
            from_status = current_day_log["points"][-1]["status"]
            start_hour = current_day_log["points"][-1]["hour"]
            end_hour = start_hour + hours_passed
            
            # Handle day rollover
            while end_hour >= 24:
                # complete the day
                dt = 24 - start_hour
                current_day_log["points"].append({"hour": 24, "status": from_status})
                logs.append(current_day_log)
                
                # new day
                start_hour = 0
                end_hour = end_hour - 24
                current_day_log = {
                    "points": [{"hour": 0, "status": from_status}],
                    "lines": []
                }
                
            if start_hour != end_hour:
                 current_day_log["points"].append({"hour": end_hour, "status": from_status})

            if status_index != from_status:
                 current_day_log["lines"].append({"hour": end_hour, "fromStatus": from_status, "toStatus": status_index})
                 current_day_log["points"].append({"hour": end_hour, "status": status_index})
                 
            curr_time += hours_passed

        # Start of trip
        stops.append({"type": "Start", "locationName": current, "lat": curr_lat, "lng": curr_lng, "time": f"Hour 0.0"})
        push_status(0.5, 2) # Pre-trip inspection (On-Duty)
        on_duty_shift += 0.5
        total_cycle += 0.5
        
        def drive_leg(distance_miles, duration_hours, start_lat, start_lng, dest_name):
            nonlocal drive_time_shift, on_duty_shift, total_cycle, dist_since_fuel, curr_time
            avg_speed = distance_miles / duration_hours if duration_hours > 0 else 60
            
            dist_remaining = distance_miles
            
            push_status(0, 2) # switch to driving
            
            while dist_remaining > 0:
                # check limits
                time_till_drive_limit = 11 - drive_time_shift
                time_till_duty_limit = 14 - on_duty_shift
                time_till_break = 8 - drive_time_shift # simplified
                
                time_till_fuel = (1000 - dist_since_fuel) / avg_speed
                
                # We need a 34 hour restart if total_cycle reaches 70
                time_till_cycle = 70 - total_cycle
                
                # Next event
                drive_segment = min(
                    dist_remaining / avg_speed,
                    time_till_drive_limit,
                    time_till_duty_limit,
                    time_till_break if time_till_break > 0 else 999,
                    time_till_fuel,
                    time_till_cycle
                )
                
                if drive_segment < 0:
                    drive_segment = 0
                    
                # Drive the segment
                push_status(drive_segment, 2) # Driving
                drive_time_shift += drive_segment
                on_duty_shift += drive_segment
                total_cycle += drive_segment
                dist_remaining -= (drive_segment * avg_speed)
                dist_since_fuel += (drive_segment * avg_speed)
                
                # Check what event triggered and handle it
                if total_cycle >= 70:
                    stops.append({"type": "34-Hr Restart", "locationName": f"Route to {dest_name}", "lat": start_lat, "lng": start_lng, "time": f"Hour {curr_time:.1f}"})
                    push_status(0, 0) # Off-duty
                    push_status(34, 0) 
                    total_cycle = 0
                    drive_time_shift = 0
                    on_duty_shift = 0
                    push_status(0, 2) # Switch back to driving
                elif on_duty_shift >= 14 or drive_time_shift >= 11:
                    stops.append({"type": "10-Hr Rest", "locationName": f"Route to {dest_name}", "lat": start_lat, "lng": start_lng, "time": f"Hour {curr_time:.1f}"})
                    push_status(0, 1) # Sleeper / off duty
                    push_status(10, 1)
                    drive_time_shift = 0
                    on_duty_shift = 0
                    push_status(0, 2) # Switch back
                elif drive_time_shift >= 8 and time_till_break <= 0:
                    stops.append({"type": "30-Min Break", "locationName": f"Route to {dest_name}", "lat": start_lat, "lng": start_lng, "time": f"Hour {curr_time:.1f}"})
                    push_status(0, 0) # Off duty
                    push_status(0.5, 0) 
                    on_duty_shift += 0.5 # counts toward 14 hr window
                    push_status(0, 2) # Switch back
                elif dist_since_fuel >= 1000:
                    stops.append({"type": "Fueling", "locationName": f"Route to {dest_name}", "lat": start_lat, "lng": start_lng, "time": f"Hour {curr_time:.1f}"})
                    push_status(0, 3) # On duty
                    push_status(0.5, 3)
                    dist_since_fuel = 0
                    on_duty_shift += 0.5
                    total_cycle += 0.5
                    push_status(0, 2) # Switch back

        # Drive leg 1
        drive_leg(leg1_dist, leg1_dur, pick_lat, pick_lng, pickup)
        
        # Pickup (On Duty not driving)
        push_status(0, 3) 
        push_status(1, 3) # 1 hour for pickup
        on_duty_shift += 1
        total_cycle += 1
        stops.append({"type": "Pickup", "locationName": pickup, "lat": pick_lat, "lng": pick_lng, "time": f"Hour {curr_time:.1f}"})
        
        # Drive leg 2
        drive_leg(leg2_dist, leg2_dur, drop_lat, drop_lng, dropoff)
        
        # Dropoff (On Duty not driving)
        push_status(0, 3)
        push_status(1, 3) # 1 hour dropoff
        on_duty_shift += 1
        total_cycle += 1
        stops.append({"type": "Dropoff", "locationName": dropoff, "lat": drop_lat, "lng": drop_lng, "time": f"Hour {curr_time:.1f}"})
        
        # End shift
        push_status(0, 0) # Off duty
        push_status(1, 0)
        
        # Complete last log
        current_day_log["points"].append({"hour": 24, "status": current_day_log["points"][-1]["status"]})
        logs.append(current_day_log)
        
        # Clean logs (ensure hour doesn't exceed 24)
        for log in logs:
            log["points"] = [p for p in log["points"] if p["hour"] <= 24]
        
        return Response({
            "routeCoords": full_route,
            "stops": stops,
            "logs": logs
        })
