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
    toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 25px;
        background: ${type === 'success' ? '#4caf50' : type === 'error' ? '#ff4e4e' : '#6fb1fc'};
        color: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        z-index: 10000;
        font-weight: 500;
        transition: opacity 0.3s ease;
    `;
    document.body.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function validateForm(text, userName, mediaFile, tags, postType, pollQuestion, pollOptions) {
    const errors = [];

    // Validate user name
    if (!userName || userName.trim().length < 2) {
        errors.push("Name must be at least 2 characters long");
    }

    // Validate content
    if (!text || text.length < 10) {
        errors.push("Content must be at least 10 characters long");
    }
    if (text.length > 1000) {
        errors.push("Content must be less than 1000 characters");
    }

    // Validate poll-specific fields
    if (postType === 'poll') {
        if (!pollQuestion || pollQuestion.trim().length < 5) {
            errors.push("Poll question must be at least 5 characters long");
        }
        
        const validOptions = pollOptions.filter(opt => opt.trim().length > 0);
        if (validOptions.length < 2) {
            errors.push("Poll must have at least 2 options");
        }
        if (validOptions.length > 10) {
            errors.push("Poll cannot have more than 10 options");
        }
    }

    // Validate media file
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

    // Validate tags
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
        counter.style.cssText = `
            text-align: right;
            font-size: 0.8rem;
            color: #888;
            margin-top: 5px;
        `;
        container.appendChild(counter);
    }

    function updateCounter() {
        const length = textarea.value.length;
        const maxLength = 1000;
        const remaining = maxLength - length;

        counter.textContent = `${length}/${maxLength} characters`;

        if (remaining < 50) {
            counter.style.color = '#ff4e4e';
        } else if (remaining < 100) {
            counter.style.color = '#ff7b54';
        } else {
            counter.style.color = '#888';
        }
    }

    textarea.addEventListener("input", updateCounter);
    updateCounter();
}

// --- Poll Options Management ---
function setupPollOptions() {
    const addButton = document.getElementById("addPollOption");
    const pollOptionsContainer = document.getElementById("pollOptions");

    if (!addButton || !pollOptionsContainer) return;

    // Add option handler
    addButton.addEventListener("click", function() {
        const currentOptions = pollOptionsContainer.querySelectorAll(".poll-option-input");
        if (currentOptions.length >= 10) {
            showMessage("Maximum 10 poll options allowed", "error");
            return;
        }

        const optionDiv = document.createElement("div");
        optionDiv.className = "poll-option-input";
        optionDiv.style.cssText = `
            display: flex;
            gap: 10px;
            margin-bottom: 10px;
            align-items: center;
        `;
        
        optionDiv.innerHTML = `
            <input type="text" placeholder="Option ${currentOptions.length + 1}" class="poll-option-text" maxlength="100" style="flex: 1;">
            <button type="button" class="remove-poll-option danger-btn" style="padding: 8px 12px; font-size: 0.8rem;">❌</button>
        `;
        
        pollOptionsContainer.appendChild(optionDiv);
        
        // Add remove handler
        const removeBtn = optionDiv.querySelector(".remove-poll-option");
        removeBtn.addEventListener("click", function() {
            if (pollOptionsContainer.querySelectorAll(".poll-option-input").length <= 2) {
                showMessage("Poll must have at least 2 options", "error");
                return;
            }
            optionDiv.remove();
            updatePollOptionNumbers();
        });
    });

    // Setup existing remove buttons
    pollOptionsContainer.querySelectorAll(".remove-poll-option").forEach(btn => {
        btn.addEventListener("click", function() {
            if (pollOptionsContainer.querySelectorAll(".poll-option-input").length <= 2) {
                showMessage("Poll must have at least 2 options", "error");
                return;
            }
            btn.closest(".poll-option-input").remove();
            updatePollOptionNumbers();
        });
    });

    function updatePollOptionNumbers() {
        const options = pollOptionsContainer.querySelectorAll(".poll-option-input");
        options.forEach((opt, index) => {
            const input = opt.querySelector(".poll-option-text");
            if (input.placeholder.startsWith("Option")) {
                input.placeholder = `Option ${index + 1}`;
            }
        });
    }
}

// --- Post Type Selection ---
window.selectPostType = function(type) {
    currentPostType = type;
    const regularBtn = document.getElementById('regularPostBtn');
    const pollBtn = document.getElementById('pollPostBtn');
    const pollSection = document.getElementById('pollSection');
    const submitBtnText = document.getElementById('submitBtnText');
    
    if (type === 'poll') {
        regularBtn.style.opacity = '0.6';
        pollBtn.style.opacity = '1';
        pollSection.style.display = 'block';
        submitBtnText.textContent = 'Create Poll';
        
        // Make poll fields required
        document.getElementById('pollQuestion').setAttribute('required', 'required');
    } else {
        regularBtn.style.opacity = '1';
        pollBtn.style.opacity = '0.6';
        pollSection.style.display = 'none';
        submitBtnText.textContent = 'Submit News';
        
        // Remove required from poll fields
        document.getElementById('pollQuestion').removeAttribute('required');
    }
};

// --- Add Tag Helper ---
window.addTag = function(tagName) {
    const tagsInput = document.getElementById('tags');
    const currentTags = tagsInput.value.trim();
    
    if (currentTags === '') {
        tagsInput.value = tagName;
    } else if (!currentTags.toLowerCase().includes(tagName.toLowerCase())) {
        tagsInput.value = currentTags + ', ' + tagName;
    }
    
    // Visual feedback
    event.target.style.transform = 'scale(0.95)';
    setTimeout(() => {
        event.target.style.transform = 'scale(1)';
    }, 100);
};

// --- Main Form Handler ---
document.addEventListener("DOMContentLoaded", function () {
    console.log("🐀 Submit page loaded");

    setupCharacterCounter();
    setupPollOptions();

    const form = document.getElementById("newsForm");
    if (!form) {
        console.error("🐀 Form not found!");
        return;
    }

    form.addEventListener("submit", async function (e) {
        e.preventDefault();
        console.log("🐀 Form submitted");

        // Get form values
        const userName = document.getElementById("userName").value.trim();
        const userHandle = document.getElementById("userHandle").value.trim();
        const text = document.getElementById("newsText").value.trim();
        const mediaFile = document.getElementById("mediaUpload").files[0];
        const tagsInput = document.getElementById("tags").value.trim();
        const tags = tagsInput ? tagsInput.split(",").map(tag => tag.trim()).filter(tag => tag) : [];
        const priority = document.querySelector('input[name="priority"]:checked').value;

        // Get poll data if it's a poll
        let pollQuestion = '';
        let pollOptions = [];
        let allowMultipleVotes = false;

        if (currentPostType === 'poll') {
            pollQuestion = document.getElementById("pollQuestion").value.trim();
            const optionInputs = document.querySelectorAll(".poll-option-text");
            pollOptions = Array.from(optionInputs)
                .map(input => input.value.trim())
                .filter(opt => opt.length > 0);
            allowMultipleVotes = document.getElementById("allowMultipleVotes").checked;
        }

        // Validate form
        const validationErrors = validateForm(text, userName, mediaFile, tags, currentPostType, pollQuestion, pollOptions);
        if (validationErrors.length > 0) {
            showMessage(validationErrors.join(". "), "error");
            return;
        }

        showLoading();

        try {
            let mediaUrl = "";
            let mediaType = "";

            // Upload media if present
            if (mediaFile) {
                console.log("🐀 Uploading media...");
                mediaUrl = await uploadToCloudinary(mediaFile);
                mediaType = mediaFile.type.startsWith("video") ? "video" : "image";
                console.log("🐀 Media uploaded successfully:", mediaUrl);
            }

            // Create post object
            const newPost = {
                text,
                userName,
                userHandle: userHandle || null,
                media: mediaUrl,
                mediaType,
                tags,
                priority,
                timestamp: serverTimestamp(),
                likes: 0,
                postType: currentPostType
            };

            // Add poll-specific fields
            if (currentPostType === 'poll') {
                newPost.pollQuestion = pollQuestion;
                newPost.pollOptions = pollOptions.map(option => ({
                    text: option,
                    votes: 0
                }));
                newPost.allowMultipleVotes = allowMultipleVotes;
                newPost.voters = [];
            }

            console.log("🐀 Saving post to database...");
            await addDoc(collection(db, "posts"), newPost);

            hideLoading();
            showMessage("🐀 " + (currentPostType === 'poll' ? "Poll created" : "News submitted") + " successfully!", "success");

            // Reset form
            form.reset();
            setupCharacterCounter();
            
            // Reset to regular post type
            selectPostType('regular');

            // Remove media preview if exists
            const existingPreview = document.querySelector(".media-preview");
            if (existingPreview) existingPreview.remove();

            // Redirect after delay
            setTimeout(() => window.location.href = "index.html", 1500);

        } catch (error) {
            console.error("🐀 Error submitting post:", error);
            hideLoading();

            let errorMessage = "Failed to submit. ";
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

    // Media preview handler
    const mediaUpload = document.getElementById("mediaUpload");
    mediaUpload.addEventListener("change", function (e) {
        const file = e.target.files[0];
        if (!file) return;

        const existingPreview = document.querySelector(".media-preview");
        if (existingPreview) existingPreview.remove();

        const preview = document.createElement("div");
        preview.className = "media-preview";
        preview.style.cssText = `
            margin: 15px 0;
            padding: 15px;
            background: #f8f9fa;
            border-radius: 8px;
            border: 2px dashed var(--border-light);
        `;

        const fileInfo = document.createElement("p");
        fileInfo.className = "file-info";
        fileInfo.textContent = `Selected: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
        fileInfo.style.cssText = `
            margin: 0 0 10px 0;
            font-size: 0.85rem;
            color: #666;
        `;
        preview.appendChild(fileInfo);

        if (file.type.startsWith("image")) {
            const img = document.createElement("img");
            img.className = "preview-image";
            img.src = URL.createObjectURL(file);
            img.style.cssText = `
                max-width: 100%;
                border-radius: 8px;
                display: block;
            `;
            preview.appendChild(img);
        } else if (file.type.startsWith("video")) {
            const video = document.createElement("video");
            video.className = "preview-video";
            video.controls = true;
            video.src = URL.createObjectURL(file);
            video.style.cssText = `
                max-width: 100%;
                border-radius: 8px;
                display: block;
            `;
            preview.appendChild(video);
        }

        mediaUpload.parentNode.insertBefore(preview, mediaUpload.nextSibling);

        console.log("🐀 Media preview created");
    });

    console.log("🐀 Submit page initialized successfully");
});