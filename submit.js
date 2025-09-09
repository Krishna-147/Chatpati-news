console.log("submit.js is running 🐀");

// --- Firebase Setup ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp }
from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyChyzBTKhR6BqGSirHksHXrSIzIoMIJBBg",
    authDomain: "chatpati-news-b0da2.firebaseapp.com",
    projectId: "chatpati-news-b0da2",
    storageBucket: "chatpati-news-b0da2.appspot.com",
    messagingSenderId: "371334762322",
    appId: "1:371334762322:web:56baa8e5bb215f3dd1b48b"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// --- Utility Functions ---
function showLoading() {
    const modal = document.getElementById("loadingModal");
    if (modal) {
        modal.style.display = "flex";
    }
}

function hideLoading() {
    const modal = document.getElementById("loadingModal");
    if (modal) {
        modal.style.display = "none";
    }
}

function showMessage(message, type = "info") {
    // Create toast notification
    const toast = document.createElement("div");
    toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        border-radius: 8px;
        color: white;
        font-weight: 500;
        z-index: 10001;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        transition: all 0.3s ease;
        max-width: 300px;
    `;
    
    switch(type) {
        case "success":
            toast.style.background = "linear-gradient(45deg, #4caf50, #45a049)";
            break;
        case "error":
            toast.style.background = "linear-gradient(45deg, #ff4e4e, #d63e3e)";
            break;
        default:
            toast.style.background = "linear-gradient(45deg, #6fb1fc, #5a9ce0)";
    }
    
    toast.textContent = message;
    document.body.appendChild(toast);
    
    // Auto remove after 4 seconds
    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateX(100%)";
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 300);
    }, 4000);
}

function validateForm(text, mediaFile, tags) {
    const errors = [];
    
    // Text validation
    if (!text || text.length < 10) {
        errors.push("News text must be at least 10 characters long");
    }
    
    if (text.length > 1000) {
        errors.push("News text must be less than 1000 characters");
    }
    
    // Media validation
    if (mediaFile) {
        const maxSize = 50 * 1024 * 1024; // 50MB
        if (mediaFile.size > maxSize) {
            errors.push("Media file must be smaller than 50MB");
        }
        
        const allowedTypes = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'video/mp4', 'video/webm', 'video/quicktime'
        ];
        
        if (!allowedTypes.includes(mediaFile.type)) {
            errors.push("Unsupported file type. Please use JPG, PNG, GIF, WebP, MP4, or WebM");
        }
    }
    
    // Tags validation
    if (tags && tags.length > 10) {
        errors.push("Maximum 10 tags allowed");
    }
    
    return errors;
}

async function uploadToCloudinary(file) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "unsigned_preset");
    
    // Determine resource type based on file type
    const resourceType = file.type.startsWith("video") ? "video" : "image";
    
    const response = await fetch(`https://api.cloudinary.com/v1_1/dfrtdgcrs/${resourceType}/upload`, {
        method: "POST",
        body: formData
    });
    
    if (!response.ok) {
        throw new Error(`Upload failed: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    
    if (data.error) {
        throw new Error(data.error.message || "Upload failed");
    }
    
    return data.secure_url;
}

// --- Character Counter ---
function setupCharacterCounter() {
    const textarea = document.getElementById("newsText");
    const container = textarea.parentNode;
    
    const counter = document.createElement("div");
    counter.className = "char-counter";
    container.appendChild(counter);
    
    function updateCounter() {
        const length = textarea.value.length;
        const maxLength = 1000;
        const remaining = maxLength - length;
        
        counter.textContent = `${length}/${maxLength} characters`;
        
        if (remaining < 50) {
            counter.className = "char-counter error";
        } else if (remaining < 100) {
            counter.className = "char-counter warning";
        } else {
            counter.className = "char-counter";
        }
    }
    
    textarea.addEventListener("input", updateCounter);
    updateCounter(); // Initial call
}

// --- Main Form Handler ---
document.addEventListener("DOMContentLoaded", function() {
    console.log("🐀 Submit page loaded");
    
    // Setup character counter
    setupCharacterCounter();
    
    // Form submission
    const form = document.getElementById("newsForm");
    if (!form) {
        console.error("🐀 Form not found!");
        return;
    }
    
    form.addEventListener("submit", async function(e) {
        e.preventDefault();
        console.log("🐀 Form submitted");
        
        // Get form data
        const text = document.getElementById("newsText").value.trim();
        const mediaFile = document.getElementById("mediaUpload").files[0];
        const tagsInput = document.getElementById("tags").value.trim();
        const tags = tagsInput ? tagsInput.split(",").map(tag => tag.trim()).filter(tag => tag) : [];
        
        // Validate form
        const validationErrors = validateForm(text, mediaFile, tags);
        if (validationErrors.length > 0) {
            showMessage(validationErrors.join(". "), "error");
            return;
        }
        
        // Show loading
        showLoading();
        
        try {
            let mediaUrl = "";
            let mediaType = "";
            
            // Upload media if provided
            if (mediaFile) {
                console.log("🐀 Uploading media...");
                mediaUrl = await uploadToCloudinary(mediaFile);
                mediaType = mediaFile.type.startsWith("video") ? "video" : "image";
                console.log("🐀 Media uploaded successfully:", mediaUrl);
            }
            
            // Create post object
            const newPost = {
                text,
                media: mediaUrl,
                mediaType,
                tags,
                timestamp: serverTimestamp(),
                likes: 0
            };
            
            // Save to Firestore
            console.log("🐀 Saving post to database...");
            await addDoc(collection(db, "posts"), newPost);
            
            // Success
            hideLoading();
            showMessage("🐀 News submitted successfully!", "success");
            
            // Reset form
            form.reset();
            setupCharacterCounter(); // Reset counter
            
            // Redirect after short delay
            setTimeout(() => {
                window.location.href = "index.html";
            }, 1500);
            
        } catch (error) {
            console.error("🐀 Error submitting post:", error);
            hideLoading();
            
            let errorMessage = "Failed to submit news. ";
            
            if (error.message.includes("upload")) {
                errorMessage += "There was an issue uploading your media. ";
            } else if (error.message.includes("network")) {
                errorMessage += "Please check your internet connection. ";
            } else {
                errorMessage += "Please try again. ";
            }
            
            showMessage(errorMessage, "error");
        }
    });
    
    // Preview media uploads
    const mediaUpload = document.getElementById("mediaUpload");
    mediaUpload.addEventListener("change", function(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        // Remove existing preview
        const existingPreview = document.querySelector(".media-preview");
        if (existingPreview) {
            existingPreview.remove();
        }
        
        // Create preview container
        const preview = document.createElement("div");
        preview.className = "media-preview";
        preview.style.cssText = `
            margin: 15px 0;
            text-align: center;
            padding: 15px;
            border: 1px solid var(--border-light);
            border-radius: 8px;
            background: #f8f9fa;
        `;
        
        // File info
        const fileInfo = document.createElement("p");
        fileInfo.style.cssText = "margin: 0 0 10px 0; font-size: 0.9rem; color: #666;";
        fileInfo.textContent = `Selected: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
        preview.appendChild(fileInfo);
        
        // Create preview element
        if (file.type.startsWith("image")) {
            const img = document.createElement("img");
            img.className = "preview-image";
            img.src = URL.createObjectURL(file);
            preview.appendChild(img);
        } else if (file.type.startsWith("video")) {
            const video = document.createElement("video");
            video.className = "preview-video";
            video.controls = true;
            video.src = URL.createObjectURL(file);
            preview.appendChild(video);
        }
        
        // Insert preview after the file input
        mediaUpload.parentNode.insertBefore(preview, mediaUpload.nextSibling);
        
        console.log("🐀 Media preview created");
    });
    
    console.log("🐀 Submit page initialized successfully");
});