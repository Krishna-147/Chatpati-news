// --- Firebase Setup ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp }
from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};


// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

console.log("submit.js is running 🐀");

let currentPostType = 'regular';

// --- Utility Functions ---
function showLoading() {
    const modal = document.getElementById("loadingModal");
    if (modal) modal.style.display = "flex";
}

function hideLoading() {
    const modal = document.getElementById("loadingModal");
    if (modal) modal.style.display = "none";
}

function showMessage(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
        toast.classList.add("hide");
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function validateForm(text, mediaFile, tags) {
    const errors = [];

    if (!text || text.length < 10) {
        errors.push("News text must be at least 10 characters long");
    }
    if (text.length > 1000) {
        errors.push("News text must be less than 1000 characters");
    }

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

    if (tags && tags.length > 10) {
        errors.push("Maximum 10 tags allowed");
    }

    return errors;
}

async function uploadToCloudinary(file) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET);

    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const resourceType = file.type.startsWith("video") ? "video" : "image";

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
      {
        method: "POST",
        body: formData
      }
    );

    if (!response.ok) throw new Error(`Upload failed: ${response.status} ${response.statusText}`);

    const data = await response.json();
    if (data.error) throw new Error(data.error.message || "Upload failed");

    return data.secure_url;
}

// --- Character Counter ---
function setupCharacterCounter() {
    const textarea = document.getElementById("newsText");
    const container = textarea.parentNode;

    let counter = container.querySelector(".char-counter");
    if (!counter) {
        counter = document.createElement("div");
        counter.className = "char-counter";
        container.appendChild(counter);
    }

    function updateCounter() {
        const length = textarea.value.length;
        const maxLength = 1000;
        const remaining = maxLength - length;

        counter.textContent = `${length}/${maxLength} characters`;

        counter.classList.remove("warning", "error");
        if (remaining < 50) counter.classList.add("error");
        else if (remaining < 100) counter.classList.add("warning");
    }

    textarea.addEventListener("input", updateCounter);
    updateCounter();
}

// --- Main Form Handler ---
document.addEventListener("DOMContentLoaded", function () {
    console.log("🐀 Submit page loaded");

    setupCharacterCounter();

    const form = document.getElementById("newsForm");
    if (!form) {
        console.error("🐀 Form not found!");
        return;
    }

    form.addEventListener("submit", async function (e) {
        e.preventDefault();
        console.log("🐀 Form submitted");

        const text = document.getElementById("newsText").value.trim();
        const mediaFile = document.getElementById("mediaUpload").files[0];
        const tagsInput = document.getElementById("tags").value.trim();
        const tags = tagsInput ? tagsInput.split(",").map(tag => tag.trim()).filter(tag => tag) : [];

        const validationErrors = validateForm(text, mediaFile, tags);
        if (validationErrors.length > 0) {
            showMessage(validationErrors.join(". "), "error");
            return;
        }

        showLoading();

        try {
            let mediaUrl = "";
            let mediaType = "";

            if (mediaFile) {
                console.log("🐀 Uploading media...");
                mediaUrl = await uploadToCloudinary(mediaFile);
                mediaType = mediaFile.type.startsWith("video") ? "video" : "image";
                console.log("🐀 Media uploaded successfully:", mediaUrl);
            }

            const newPost = {
                text,
                media: mediaUrl,
                mediaType,
                tags,
                timestamp: serverTimestamp(),
                likes: 0
            };

            console.log("🐀 Saving post to database...");
            await addDoc(collection(db, "posts"), newPost);

            hideLoading();
            showMessage("🐀 News submitted successfully!", "success");

            form.reset();
            setupCharacterCounter();

            setTimeout(() => window.location.href = "index.html", 1500);

        } catch (error) {
            console.error("🐀 Error submitting post:", error);
            hideLoading();

            let errorMessage = "Failed to submit news. ";
            if (error.message.includes("upload")) errorMessage += "There was an issue uploading your media. ";
            else if (error.message.includes("network")) errorMessage += "Please check your internet connection. ";
            else errorMessage += "Please try again. ";

            showMessage(errorMessage, "error");
        }
    });

    const mediaUpload = document.getElementById("mediaUpload");
    mediaUpload.addEventListener("change", function (e) {
        const file = e.target.files[0];
        if (!file) return;

        const existingPreview = document.querySelector(".media-preview");
        if (existingPreview) existingPreview.remove();

        const preview = document.createElement("div");
        preview.className = "media-preview";

        const fileInfo = document.createElement("p");
        fileInfo.className = "file-info";
        fileInfo.textContent = `Selected: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
        preview.appendChild(fileInfo);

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

        mediaUpload.parentNode.insertBefore(preview, mediaUpload.nextSibling);

        console.log("🐀 Media preview created");
    });

    console.log("🐀 Submit page initialized successfully");
});
