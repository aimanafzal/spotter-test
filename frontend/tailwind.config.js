export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Outfit"', 'sans-serif'],
            },
            colors: {
                brand: {
                    dark: '#020617',
                    card: '#0f172a',
                    accent: '#10b981',
                }
            }
        },
    },
    plugins: [],
}
