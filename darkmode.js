// darkmode.js - Dark mode toggle functionality
console.log("darkmode.js is running 🐀");

// Function to toggle dark mode
function toggleDarkMode() {
    const body = document.body;
    const isDarkMode = body.classList.contains('dark-mode');
    
    if (isDarkMode) {
        body.classList.remove('dark-mode');
        localStorage.setItem('darkMode', 'false');
        console.log('🐀 Switched to light mode');
    } else {
        body.classList.add('dark-mode');
        localStorage.setItem('darkMode', 'true');
        console.log('🐀 Switched to dark mode');
    }
    
    // Update button text
    updateDarkModeButton();
}

// Function to update dark mode button text
function updateDarkModeButton() {
    const button = document.getElementById('darkModeToggle');
    if (button) {
        const isDarkMode = document.body.classList.contains('dark-mode');
        button.textContent = isDarkMode ? '☀️ Light Mode' : '🌙 Dark Mode';
    }
}

// Function to initialize dark mode based on saved preference
function initDarkMode() {
    // Check for saved dark mode preference or default to light mode
    const savedDarkMode = localStorage.getItem('darkMode');
    const prefersDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    // Apply dark mode if user previously selected it, or if they prefer dark mode and haven't set a preference
    if (savedDarkMode === 'true' || (savedDarkMode === null && prefersDarkMode)) {
        document.body.classList.add('dark-mode');
        console.log('🐀 Dark mode initialized');
    } else {
        document.body.classList.remove('dark-mode');
        console.log('🐀 Light mode initialized');
    }
    
    // Update button text
    updateDarkModeButton();
}

// Initialize dark mode when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initDarkMode();
    
    // Add event listener to dark mode toggle button
    const darkModeButton = document.getElementById('darkModeToggle');
    if (darkModeButton) {
        darkModeButton.addEventListener('click', toggleDarkMode);
        console.log('🐀 Dark mode toggle button initialized');
    }
});

// Listen for system theme changes
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(e) {
    // Only auto-switch if user hasn't manually set a preference
    const savedDarkMode = localStorage.getItem('darkMode');
    if (savedDarkMode === null) {
        if (e.matches) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
        updateDarkModeButton();
        console.log('🐀 Auto-switched theme based on system preference');
    }
});

// Export functions for use in other scripts if needed
window.toggleDarkMode = toggleDarkMode;
window.initDarkMode = initDarkMode;