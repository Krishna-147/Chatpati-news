console.log("feed.js is running 🐀");
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getFirestore, collection, query, orderBy,
    doc, updateDoc, deleteDoc, increment,
    addDoc, serverTimestamp, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyChyzBTKhR6BqGSirHksHXrSIzIoMIJBBg",
    authDomain: "chatpati-news-b0da2.firebaseapp.com",
    projectId: "chatpati-news-b0da2",
    storageBucket: "chatpati-news-b0da2.appspot.com",
    messagingSenderId: "371334762322",
    appId: "1:371334762322:web:56baa8e5bb215f3dd1b48b"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
let allPosts = [];

// --- Cloudinary Upload Helper ---
async function uploadToCloudinary(file) {
    const url = `https://api.cloudinary.com/v1_1/dfrtdgcrs/upload`;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "unsigned_preset");
    const res = await fetch(url, { method: "POST", body: formData });
    const data = await res.json();
    return data.secure_url;
}

// --- Search functionality ---
function performSearch() {
    const searchTerm = document.getElementById("searchInput").value.trim().toLowerCase();
    
    if (!searchTerm) {
        renderPosts(allPosts);
        return;
    }
    
    const filteredPosts = allPosts.filter(post => {
        // Search in text content
        const textMatch = post.text && post.text.toLowerCase().includes(searchTerm);
        
        // Search in tags
        const tagMatch = post.tags && post.tags.some(tag => 
            tag.toLowerCase().includes(searchTerm.replace('#', ''))
        );
        
        return textMatch || tagMatch;
    });
    
    renderPosts(filteredPosts);
    console.log(`🐀 Search results: ${filteredPosts.length} posts found`);
}

// --- Handle new post submission (for inline post form if exists) ---
const postForm = document.getElementById("postForm");
if (postForm) {
    postForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const text = document.getElementById("newsText").value.trim();
        const fileInput = document.getElementById("mediaInput");
        const tagsInput = document.getElementById("tagsInput").value.trim();

        let mediaUrl = "";
        let mediaType = "";

        if (fileInput.files.length > 0) {
            const file = fileInput.files[0];
            try {
                mediaUrl = await uploadToCloudinary(file);
                mediaType = file.type.startsWith("video") ? "video" : "image";
            } catch (error) {
                console.error("🐀 Upload failed:", error);
                alert("Failed to upload media. Please try again.");
                return;
            }
        }

        try {
            await addDoc(collection(db, "posts"), {
                text,
                media: mediaUrl,
                mediaType,
                tags: tagsInput ? tagsInput.split(",").map(t => t.trim()) : [],
                timestamp: serverTimestamp(),
                likes: 0
            });
            postForm.reset();
            console.log("🐀 Post submitted successfully");
        } catch (error) {
            console.error("🐀 Error submitting post:", error);
            alert("Failed to submit post. Please try again.");
        }
    });
}

// --- Render posts with comments ---
function renderPosts(posts) {
    const feedContainer = document.getElementById("newsFeed");
    if (!feedContainer) {
        console.error("🐀 News feed container not found");
        return;
    }

    feedContainer.innerHTML = "";

    if (posts.length === 0) {
        feedContainer.innerHTML = `
            <div class="no-posts" style="text-align: center; padding: 40px; color: #888;">
                <h3>No posts found 🐀</h3>
                <p>Try a different search term or add some news!</p>
            </div>
        `;
        return;
    }

    posts.forEach(({ id, ...post }) => {
        const postDiv = document.createElement("div");
        postDiv.classList.add("news");

        // Text content
        if (post.text) {
            const textEl = document.createElement("p");
            textEl.textContent = post.text;
            postDiv.appendChild(textEl);
        }

        // Media content
        if (post.media) {
            if (post.mediaType === "image") {
                const img = document.createElement("img");
                img.src = post.media;
                img.classList.add("post-media");
                img.alt = "Post image";
                img.onerror = function() {
                    this.style.display = 'none';
                    console.log("🐀 Failed to load image:", post.media);
                };
                postDiv.appendChild(img);
            } else if (post.mediaType === "video") {
                const video = document.createElement("video");
                video.src = post.media;
                video.controls = true;
                video.classList.add("post-media");
                video.onerror = function() {
                    this.style.display = 'none';
                    console.log("🐀 Failed to load video:", post.media);
                };
                postDiv.appendChild(video);
            }
        }

        // Tags
        if (post.tags && post.tags.length > 0) {
            const tagsEl = document.createElement("p");
            tagsEl.classList.add("tags");
            tagsEl.textContent = `#${post.tags.join(" #")}`;
            postDiv.appendChild(tagsEl);
        }

        // Timestamp
        if (post.timestamp) {
            const timeEl = document.createElement("small");
            timeEl.classList.add("timestamp");
            
            try {
                if (post.timestamp.toDate) {
                    const date = post.timestamp.toDate();
                    timeEl.textContent = date.toLocaleString();
                } else {
                    timeEl.textContent = post.timestamp;
                }
            } catch (error) {
                timeEl.textContent = "Unknown time";
                console.error("🐀 Error formatting timestamp:", error);
            }
            
            postDiv.appendChild(timeEl);
        }

        // Action buttons (like, edit, delete)
        const actions = document.createElement("div");
        actions.classList.add("like-section");

        // Like button
        const likeBtn = document.createElement("button");
        likeBtn.textContent = `🐀 Like (${post.likes || 0})`;
        likeBtn.classList.add("success-btn");
        likeBtn.addEventListener("click", async () => {
            try {
                await updateDoc(doc(db, "posts", id), { likes: increment(1) });
                console.log("🐀 Post liked");
            } catch (error) {
                console.error("🐀 Error liking post:", error);
            }
        });
        actions.appendChild(likeBtn);

        // Edit button
        const editBtn = document.createElement("button");
        editBtn.textContent = "✏️ Edit";
        editBtn.classList.add("secondary-btn");
        editBtn.addEventListener("click", async () => {
            const newText = prompt("Update news text:", post.text || "");
            const newTags = prompt("Update tags (comma separated):", post.tags ? post.tags.join(", ") : "");
            
            if (newText !== null && newText !== post.text) {
                try {
                    await updateDoc(doc(db, "posts", id), {
                        text: newText.trim(),
                        tags: newTags ? newTags.split(",").map(t => t.trim()) : []
                    });
                    console.log("🐀 Post updated");
                } catch (error) {
                    console.error("🐀 Error updating post:", error);
                }
            }
        });
        actions.appendChild(editBtn);

        // Delete button
        const delBtn = document.createElement("button");
        delBtn.textContent = "🗑️ Delete";
        delBtn.classList.add("danger-btn");
        delBtn.addEventListener("click", async () => {
            if (confirm("Are you sure you want to delete this post? 🐀")) {
                try {
                    await deleteDoc(doc(db, "posts", id));
                    console.log("🐀 Post deleted");
                } catch (error) {
                    console.error("🐀 Error deleting post:", error);
                }
            }
        });
        actions.appendChild(delBtn);

        postDiv.appendChild(actions);

        // --- Comments Section ---
        const toggleBtn = document.createElement("button");
        toggleBtn.textContent = "🐀 Show Comments";
        toggleBtn.classList.add("secondary-btn");
        postDiv.appendChild(toggleBtn);

        const commentsSection = document.createElement("div");
        commentsSection.classList.add("comments-section");
        commentsSection.style.display = "none";
        commentsSection.innerHTML = `
            <div class="commentsList"></div>
            <div style="display: flex; gap: 10px; margin-top: 10px;">
                <input type="text" placeholder="Write a comment..." class="commentInput">
                <button class="addCommentBtn">Post</button>
            </div>
        `;
        postDiv.appendChild(commentsSection);

        // Toggle comments visibility
        toggleBtn.addEventListener("click", () => {
            if (commentsSection.style.display === "none") {
                commentsSection.style.display = "block";
                toggleBtn.textContent = "🐀 Hide Comments";
            } else {
                commentsSection.style.display = "none";
                toggleBtn.textContent = "🐀 Show Comments";
            }
        });

        // Comments functionality
        const commentsRef = collection(db, "posts", id, "comments");
        const commentsList = commentsSection.querySelector(".commentsList");
        
        // Load comments in realtime
        onSnapshot(query(commentsRef, orderBy("timestamp", "asc")), (snapshot) => {
            commentsList.innerHTML = "";
            snapshot.forEach((commentDoc) => {
                const commentData = commentDoc.data();
                const commentEl = document.createElement("p");
                
                let timeStr = "";
                try {
                    if (commentData.timestamp?.toDate) {
                        timeStr = commentData.timestamp.toDate().toLocaleString();
                    }
                } catch (error) {
                    console.error("🐀 Error formatting comment timestamp:", error);
                }
                
                commentEl.textContent = `🐀 ${commentData.text}`;
                if (timeStr) {
                    commentEl.textContent += ` (${timeStr})`;
                }
                commentsList.appendChild(commentEl);
            });
        });

        // Add comment functionality
        const addCommentBtn = commentsSection.querySelector(".addCommentBtn");
        const commentInput = commentsSection.querySelector(".commentInput");
        
        // Style the comment button
        addCommentBtn.classList.add("success-btn");
        
        const submitComment = async () => {
            const text = commentInput.value.trim();
            if (!text) return;

            try {
                await addDoc(commentsRef, {
                    text,
                    timestamp: serverTimestamp()
                });
                commentInput.value = "";
                console.log("🐀 Comment added");
            } catch (error) {
                console.error("🐀 Error adding comment:", error);
                alert("Could not post comment. Please try again.");
            }
        };

        addCommentBtn.addEventListener("click", submitComment);
        
        // Allow Enter key to submit comment
        commentInput.addEventListener("keypress", (e) => {
            if (e.key === "Enter") {
                submitComment();
            }
        });

        feedContainer.appendChild(postDiv);
    });
}

// --- Search event listeners ---
document.addEventListener("DOMContentLoaded", () => {
    const searchBtn = document.getElementById("searchBtn");
    const searchInput = document.getElementById("searchInput");
    const clearSearchBtn = document.getElementById("clearSearchBtn");

    if (searchBtn) {
        searchBtn.addEventListener("click", performSearch);
    }

    if (searchInput) {
        // Allow Enter key to search
        searchInput.addEventListener("keypress", (e) => {
            if (e.key === "Enter") {
                performSearch();
            }
        });
        
        // Real-time search as user types (with debounce)
        let searchTimeout;
        searchInput.addEventListener("input", () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(performSearch, 300); // 300ms delay
        });
    }

    if (clearSearchBtn) {
        clearSearchBtn.addEventListener("click", () => {
            if (searchInput) {
                searchInput.value = "";
            }
            renderPosts(allPosts);
            console.log("🐀 Search cleared");
        });
    }
});

// --- Initialize realtime posts ---
function initRealtimePosts() {
    const postsRef = collection(db, "posts");
    const q = query(postsRef, orderBy("timestamp", "desc"));
    
    onSnapshot(q, (snapshot) => {
        allPosts = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
        }));
        
        // Only render if no active search
        const searchInput = document.getElementById("searchInput");
        if (!searchInput || !searchInput.value.trim()) {
            renderPosts(allPosts);
        } else {
            // Re-apply current search to updated posts
            performSearch();
        }
        
        console.log(`🐀 Loaded ${allPosts.length} posts`);
    }, (error) => {
        console.error("🐀 Error loading posts:", error);
        const feedContainer = document.getElementById("newsFeed");
        if (feedContainer) {
            feedContainer.innerHTML = `
                <div class="error-message" style="text-align: center; padding: 40px; color: #ff4e4e;">
                    <h3>Error loading posts 🐀</h3>
                    <p>Please refresh the page and try again.</p>
                </div>
            `;
        }
    });
}

// --- Random Cat functionality ---
async function addRandomCat() {
    try {
        console.log("🐀 Adding random cat...");
        let catUrl = "";
        
        try {
            const res = await fetch("https://api.thecatapi.com/v1/images/search");
            const data = await res.json();
            catUrl = data?.[0]?.url || "";
        } catch (apiError) {
            console.log("🐀 Cat API failed, using backup:", apiError);
            catUrl = `https://cataas.com/cat?${Date.now()}`;
        }

        if (!catUrl) {
            throw new Error("No cat URL obtained");
        }

        await addDoc(collection(db, "posts"), {
            text: "Here's a random cat for you! 🐀",
            media: catUrl,
            mediaType: "image",
            tags: ["cat", "random", "fun"],
            timestamp: serverTimestamp(),
            likes: 0
        });

        console.log("🐀 Random cat added successfully!");
        
    } catch (error) {
        console.error("🐀 Error adding random cat:", error);
        alert("Could not add a cat right now. Try again! 🐀");
    }
}

// --- Splash screen functionality ---
window.addEventListener("load", () => {
    const splash = document.getElementById("splashScreen");
    if (splash) {
        setTimeout(() => {
            splash.classList.add("fade-out");
            setTimeout(() => {
                splash.style.display = "none";
            }, 1000); // Match CSS transition duration
        }, 2000); // How long splash stays visible
    }
});

// --- Export functions to global scope ---
window.addRandomCat = addRandomCat;

// --- Initialize the app ---
console.log("🐀 Initializing Chatpati News...");
initRealtimePosts();