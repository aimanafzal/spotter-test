import { useState } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Search, Clock, Truck, CheckCircle2, Coffee, Route as RouteIcon, Fuel, Activity, Map, ArrowRight } from 'lucide-react';

function App() {
    const [formData, setFormData] = useState({
        currentLocation: '',
        pickupLocation: '',
        dropoffLocation: '',
        currentCycleUsed: '',
    });
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const apiUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
            const response = await axios.post(`${apiUrl}/api/route/`, formData);
            setResult(response.data);
        } catch (error) {
            console.error(error);
            alert('Error fetching route');
        } finally {
            setLoading(false);
        }
    };

    const drawLogs = () => {
        if (!result || !result.logs) return null;

        return (
            <div className="mt-12 space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-700">
                <h3 className="text-2xl font-bold mb-6 text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400 flex items-center gap-3">
                    <Activity className="w-6 h-6 text-emerald-400" />
                    FMCSA Compliant ELD Logs
                </h3>

                {result.logs.map((logDay, idx) => (
                    <div key={idx} className="relative overflow-hidden p-6 bg-slate-900/60 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl transition hover:border-emerald-500/30">
                        <h4 className="text-lg font-bold mb-4 text-slate-200 flex items-center gap-2">
                            <Clock className="w-5 h-5 text-emerald-500" />
                            Reporting Day {idx + 1}
                        </h4>
                        <div className="overflow-x-auto pb-4 custom-scrollbar">
                            <svg width="100%" height="240" viewBox="0 0 1250 240" className="min-w-[900px] text-xs font-mono font-medium">
                                {/* Grid Lines */}
                                {[0, 1, 2, 3].map((status, sIdx) => (
                                    <line key={sIdx} x1="100" y1={50 * sIdx + 40} x2="1220" y2={50 * sIdx + 40} stroke="#334155" strokeWidth="1" strokeDasharray="4 4" />
                                ))}
                                {Array.from({ length: 25 }).map((_, hIdx) => (
                                    <line key={`h-${hIdx}`} x1={100 + hIdx * (1100 / 24)} y1="15" x2={100 + hIdx * (1100 / 24)} y2="210" stroke="#334155" strokeWidth="1" opacity={hIdx % 4 === 0 ? 0.8 : 0.3} />
                                ))}

                                {/* Labels */}
                                <text x="15" y="45" className="fill-slate-400 tracking-wider">OFF DUTY</text>
                                <text x="15" y="95" className="fill-slate-400 tracking-wider">SLEEPER</text>
                                <text x="15" y="145" className="fill-slate-400 tracking-wider">DRIVING</text>
                                <text x="15" y="195" className="fill-slate-400 tracking-wider">ON DUTY</text>

                                {/* Times */}
                                {Array.from({ length: 25 }).map((_, hIdx) => (
                                    <text key={`ht-${hIdx}`} x={100 + hIdx * (1100 / 24)} y="28" textAnchor="middle" className="fill-slate-500 font-bold">
                                        {hIdx === 24 || hIdx === 0 ? 'M' : hIdx === 12 ? 'N' : hIdx}
                                    </text>
                                ))}

                                {/* Polyline for Statuses */}
                                <polyline
                                    fill="none"
                                    stroke="#10b981"
                                    strokeWidth="3.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    points={logDay.points.map(p => `${100 + (p.hour / 24) * 1100},${50 * p.status + 40}`).join(' ')}
                                    className="drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                                />

                                {/* Status Change Lines */}
                                {logDay.lines.map((line, lIdx) => (
                                    <line key={`l-${lIdx}`}
                                        x1={100 + (line.hour / 24) * 1100} y1={50 * line.fromStatus + 40}
                                        x2={100 + (line.hour / 24) * 1100} y2={50 * line.toStatus + 40}
                                        stroke="#10b981" strokeWidth="3.5"
                                        strokeLinecap="round"
                                        className="drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                                    />
                                ))}

                                {/* Current Points Markers */}
                                {logDay.points.map((p, pIdx) => (
                                    <circle key={`p-${pIdx}`} cx={100 + (p.hour / 24) * 1100} cy={50 * p.status + 40} r="4" fill="#020617" stroke="#10b981" strokeWidth="2.5" />
                                ))}
                            </svg>
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    const getStopIcon = (type) => {
        switch (type) {
            case 'Start': return <MapPin className="w-4 h-4 text-emerald-400" />;
            case 'Pickup': return <Truck className="w-4 h-4 text-amber-400" />;
            case 'Dropoff': return <CheckCircle2 className="w-4 h-4 text-cyan-400" />;
            case 'Fueling': return <Fuel className="w-4 h-4 text-rose-400" />;
            case '30-Min Break':
            case '10-Hr Rest': return <Coffee className="w-4 h-4 text-indigo-400" />;
            case '34-Hr Restart': return <Clock className="w-4 h-4 text-purple-400" />;
            default: return <RouteIcon className="w-4 h-4 text-slate-400" />;
        }
    };

    const getStopBadgeColor = (type) => {
        switch (type) {
            case 'Start': return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
            case 'Pickup': return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
            case 'Dropoff': return 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20';
            case 'Fueling': return 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
            case '30-Min Break':
            case '10-Hr Rest': return 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20';
            case '34-Hr Restart': return 'bg-purple-500/10 text-purple-400 border border-purple-500/20';
            default: return 'bg-slate-500/10 text-slate-400 border border-slate-500/20';
        }
    };

    return (
        <div className="min-h-screen bg-[#020617] text-slate-300 font-sans selection:bg-emerald-500/30 selection:text-white">
            {/* Background gradients */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-600/20 rounded-full blur-[120px] mix-blend-screen" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[50%] bg-cyan-600/20 rounded-full blur-[120px] mix-blend-screen" />
            </div>

            <header className="relative z-10 border-b border-slate-800/80 bg-slate-950/50 backdrop-blur-xl">
                <div className="container mx-auto px-6 py-6 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                            <RouteIcon className="w-8 h-8 text-emerald-400" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight text-white">FleetLogix <span className="text-emerald-400 font-light">ELD</span></h1>
                            <p className="text-sm font-medium text-slate-400 mt-0.5">Automated Intelligence for HOS Routing</p>
                        </div>
                    </div>
                </div>
            </header>

            <main className="relative z-10 container mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8 my-8">

                {/* Left Form Sidebar */}
                <div className="lg:col-span-4 space-y-8">
                    <div className="bg-slate-900/40 backdrop-blur-xl p-8 rounded-3xl border border-slate-800/80 shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
                        <h2 className="text-xl font-bold mb-6 text-white flex items-center gap-2">
                            <Navigation className="w-5 h-5 text-cyan-400" />
                            Trip Configuration
                        </h2>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="group">
                                <label className="flex items-center gap-2 text-sm font-semibold mb-2 text-slate-400 group-focus-within:text-emerald-400 transition-colors">
                                    <MapPin className="w-4 h-4" /> Current Location
                                </label>
                                <input
                                    className="w-full bg-slate-950/50 border border-slate-700/50 text-white placeholder:text-slate-600 p-3.5 rounded-xl focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 outline-none transition-all"
                                    type="text"
                                    placeholder="e.g. Richmond, VA"
                                    value={formData.currentLocation}
                                    onChange={(e) => setFormData({ ...formData, currentLocation: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="group">
                                <label className="flex items-center gap-2 text-sm font-semibold mb-2 text-slate-400 group-focus-within:text-emerald-400 transition-colors">
                                    <Truck className="w-4 h-4" /> Pickup Location
                                </label>
                                <input
                                    className="w-full bg-slate-950/50 border border-slate-700/50 text-white placeholder:text-slate-600 p-3.5 rounded-xl focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 outline-none transition-all"
                                    type="text"
                                    placeholder="e.g. Baltimore, MD"
                                    value={formData.pickupLocation}
                                    onChange={(e) => setFormData({ ...formData, pickupLocation: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="group">
                                <label className="flex items-center gap-2 text-sm font-semibold mb-2 text-slate-400 group-focus-within:text-emerald-400 transition-colors">
                                    <CheckCircle2 className="w-4 h-4" /> Dropoff Location
                                </label>
                                <input
                                    className="w-full bg-slate-950/50 border border-slate-700/50 text-white placeholder:text-slate-600 p-3.5 rounded-xl focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 outline-none transition-all"
                                    type="text"
                                    placeholder="e.g. Newark, NJ"
                                    value={formData.dropoffLocation}
                                    onChange={(e) => setFormData({ ...formData, dropoffLocation: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="group">
                                <label className="flex items-center gap-2 text-sm font-semibold mb-2 text-slate-400 group-focus-within:text-emerald-400 transition-colors">
                                    <Clock className="w-4 h-4" /> Hours Used in Current Cycle
                                </label>
                                <input
                                    className="w-full bg-slate-950/50 border border-slate-700/50 text-white placeholder:text-slate-600 p-3.5 rounded-xl focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 outline-none transition-all"
                                    type="number" step="0.1"
                                    placeholder="e.g. 40"
                                    value={formData.currentCycleUsed}
                                    onChange={(e) => setFormData({ ...formData, currentCycleUsed: e.target.value })}
                                    required
                                />
                            </div>

                            <button
                                className="w-full mt-4 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white p-4 rounded-xl font-bold hover:from-emerald-400 hover:to-emerald-500 active:scale-[0.98] transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_30px_rgba(16,185,129,0.5)] flex justify-center items-center gap-2"
                                type="submit"
                                disabled={loading}
                            >
                                {loading ? (
                                    <>
                                        <svg className="animate-spin h-5 w-5 text-emerald-100" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        Processing Engine...
                                    </>
                                ) : (
                                    <>
                                        <Search className="w-5 h-5" /> Calculate Route
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>

                {/* Right Content Area */}
                <div className="lg:col-span-8">
                    {result ? (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
                            {/* Map Card */}
                            <div className="bg-slate-900/40 backdrop-blur-xl p-2 rounded-3xl border border-slate-800/80 shadow-[0_8px_32px_rgba(0,0,0,0.4)] overflow-hidden">
                                <MapContainer center={result.routeCoords[0] || [39.8283, -98.5795]} zoom={6} scrollWheelZoom={false}>
                                    <style>
                                        {`.leaflet-layer,
                      .leaflet-control-zoom-in,
                      .leaflet-control-zoom-out,
                      .leaflet-control-attribution {
                        filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%);
                      }`}
                                    </style>
                                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                                    {result.routeCoords && result.routeCoords.length > 0 && <Polyline positions={result.routeCoords} color="#10b981" weight={5} opacity={0.9} />}
                                    {result.stops.map((stop, idx) => (
                                        <Marker key={idx} position={[stop.lat, stop.lng]}>
                                            <Popup className="custom-popup">
                                                <div className="font-sans">
                                                    <strong className="text-emerald-600 block mb-1 text-base">{stop.type}</strong>
                                                    <span className="text-slate-700 block text-sm">{stop.locationName}</span>
                                                    <span className="text-slate-500 font-medium text-xs mt-2 block border-t pt-1 border-slate-200">Arrival: {stop.time}</span>
                                                </div>
                                            </Popup>
                                        </Marker>
                                    ))}
                                </MapContainer>
                            </div>

                            {/* Stop Timeline */}
                            <div className="bg-slate-900/40 backdrop-blur-xl p-8 rounded-3xl border border-slate-800/80 shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
                                <h3 className="text-xl font-bold mb-6 text-white flex items-center gap-2">
                                    <Map className="w-5 h-5 text-cyan-400" />
                                    Trip Summary
                                </h3>
                                <div className="relative">
                                    <div className="absolute left-[20px] top-4 bottom-4 w-px bg-slate-700/50"></div>
                                    <ul className="space-y-6">
                                        {result.stops.map((stop, idx) => (
                                            <li key={idx} className="relative flex items-center group">
                                                {/* Line Dot connecting to stop */}
                                                <div className="absolute left-[13px] w-3.5 h-3.5 rounded-full bg-slate-800 border-2 border-emerald-500 group-hover:scale-125 transition-transform z-10 shadow-[0_0_8px_rgba(16,185,129,0.6)]"></div>

                                                <div className="flex flex-col sm:flex-row sm:justify-between items-start sm:items-center p-4 bg-slate-950/40 rounded-2xl border border-slate-800/60 shadow-sm w-full ml-[45px] hover:border-emerald-500/30 transition-colors">
                                                    <div className="flex items-center gap-4">
                                                        <div className={`flex items-center justify-center p-2 rounded-xl ${getStopBadgeColor(stop.type)}`}>
                                                            {getStopIcon(stop.type)}
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <strong className="text-white text-base">{stop.type}</strong>
                                                            </div>
                                                            <span className="text-slate-400 text-sm mt-0.5 block">{stop.locationName}</span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2 mt-3 sm:mt-0 text-slate-300 font-medium text-sm bg-slate-800/50 px-3 py-1.5 rounded-lg border border-slate-700/50">
                                                        <Clock className="w-3.5 h-3.5 text-emerald-500" />
                                                        {stop.time}
                                                    </div>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>

                            {/* SVG Logs Area */}
                            {drawLogs()}

                        </div>
                    ) : (
                        <div className="h-full min-h-[500px] flex items-center justify-center border border-dashed border-slate-700/50 rounded-3xl bg-slate-900/20 backdrop-blur-sm">
                            <div className="text-center">
                                <div className="w-20 h-20 bg-slate-800/50 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner ring-1 ring-white/5">
                                    <Map className="w-8 h-8 text-slate-500" />
                                </div>
                                <h3 className="text-xl font-bold text-slate-300 mb-2">No Trip Data Yet</h3>
                                <p className="text-slate-500 max-w-sm mx-auto">Fill out the trip configuration parameters on the left and calculate the route to see mapping and compliant ELD logs.</p>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}

export default App;
