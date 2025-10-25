console.log("feed.js is running 🐀");
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getFirestore, collection, query, orderBy, where, limit,
    doc, updateDoc, deleteDoc, increment,
    addDoc, serverTimestamp, onSnapshot, arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};


const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
let allPosts = [];
let currentFilter = 'all';
let trendingVisible = true;

// --- Utility Functions ---
function calculateTrendingScore(post) {
    const now = new Date();
    const postTime = post.timestamp?.toDate ? post.timestamp.toDate() : new Date(post.timestamp);
    const hoursOld = (now - postTime) / (1000 * 60 * 60);
    
    const decayFactor = Math.max(0.1, 1 - (hoursOld / 24));
    const likes = post.likes || 0;
    const comments = post.commentCount || 0;
    const views = post.views || 0;
    
    const score = (likes * 3 + comments * 5 + views * 0.1) * decayFactor;
    
    if (post.pinned) {
        return score * 1.5;
    }
    
    return score;
}

function getPostUrl(postId) {
    return `${window.location.origin}${window.location.pathname}?post=${postId}`;
}

function showMessage(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    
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

// --- Share Functions ---
function sharePost(postId, postText) {
    const url = getPostUrl(postId);
    const shareModal = document.getElementById('shareModal');
    const shareInput = shareModal.querySelector('.share-link-input');
    
    shareInput.value = url;
    shareModal.classList.add('active');
    
    const twitterBtn = shareModal.querySelector('.twitter-share');
    const facebookBtn = shareModal.querySelector('.facebook-share');
    const whatsappBtn = shareModal.querySelector('.whatsapp-share');
    const copyBtn = shareModal.querySelector('.copy-link');
    
    const text = encodeURIComponent(postText.substring(0, 100) + "...");
    const encodedUrl = encodeURIComponent(url);
    
    twitterBtn.onclick = () => window.open(`https://twitter.com/intent/tweet?text=${text}&url=${encodedUrl}`, '_blank');
    facebookBtn.onclick = () => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`, '_blank');
    whatsappBtn.onclick = () => window.open(`https://wa.me/?text=${text}%20${encodedUrl}`, '_blank');
    copyBtn.onclick = () => {
        navigator.clipboard.writeText(url).then(() => {
            showMessage('Link copied to clipboard! 📋', 'success');
            closeShareModal();
        });
    };
}

function closeShareModal() {
    document.getElementById('shareModal').classList.remove('active');
}

// --- Search and Filter Functions ---
function performSearch() {
    const searchTerm = document.getElementById("searchInput").value.trim().toLowerCase();
    
    if (!searchTerm) {
        renderFilteredPosts();
        return;
    }
    
    const filteredPosts = allPosts.filter(post => {
        const textMatch = post.text && post.text.toLowerCase().includes(searchTerm);
        const tagMatch = post.tags && post.tags.some(tag => 
            tag.toLowerCase().includes(searchTerm.replace('#', ''))
        );
        const userMatch = post.user && (
            post.user.name.toLowerCase().includes(searchTerm.replace('@', '')) ||
            (post.user.handle && post.user.handle.toLowerCase().includes(searchTerm.replace('@', '')))
        );
        
        return textMatch || tagMatch || userMatch;
    });
    
    renderPosts(filteredPosts);
    console.log(`🐀 Search results: ${filteredPosts.length} posts found`);
}

function setFilter(filter) {
    currentFilter = filter;
    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelector(`[data-filter="${filter}"]`).classList.add('active');
    renderFilteredPosts();
}

function renderFilteredPosts() {
    let filteredPosts = [...allPosts];
    
    switch (currentFilter) {
        case 'pinned':
            filteredPosts = filteredPosts.filter(post => post.pinned);
            break;
        case 'polls':
            filteredPosts = filteredPosts.filter(post => post.type === 'poll');
            break;
        case 'trending':
            filteredPosts = filteredPosts
                .map(post => ({ ...post, trendingScore: calculateTrendingScore(post) }))
                .filter(post => post.trendingScore > 1)
                .sort((a, b) => b.trendingScore - a.trendingScore);
            break;
        case 'recent':
            filteredPosts = filteredPosts
                .sort((a, b) => {
                    const aTime = a.timestamp?.toDate ? a.timestamp.toDate() : new Date(a.timestamp);
                    const bTime = b.timestamp?.toDate ? b.timestamp.toDate() : new Date(b.timestamp);
                    return bTime - aTime;
                })
                .slice(0, 20);
            break;
        default:
            filteredPosts = filteredPosts.sort((a, b) => {
                if (a.pinned && !b.pinned) return -1;
                if (!a.pinned && b.pinned) return 1;
                const aTime = a.timestamp?.toDate ? a.timestamp.toDate() : new Date(a.timestamp);
                const bTime = b.timestamp?.toDate ? b.timestamp.toDate() : new Date(b.timestamp);
                return bTime - aTime;
            });
    }
    
    renderPosts(filteredPosts);
}

// --- Trending Functions ---
function renderTrendingPosts() {
    const trendingContainer = document.getElementById("trendingPosts");
    if (!trendingContainer) return;
    
    const trendingPosts = allPosts
        .map(post => ({ ...post, trendingScore: calculateTrendingScore(post) }))
        .filter(post => post.trendingScore > 0.5)
        .sort((a, b) => b.trendingScore - a.trendingScore)
        .slice(0, 5);
    
    if (trendingPosts.length === 0) {
        trendingContainer.innerHTML = '<p class="no-trending">No trending posts yet 🐀</p>';
        return;
    }
    
    trendingContainer.innerHTML = trendingPosts.map((post, index) => `
        <div class="trending-item" onclick="scrollToPost('${post.id}')">
            <div class="trending-item-text">
                ${index + 1}. ${post.text.substring(0, 80)}${post.text.length > 80 ? '...' : ''}
            </div>
            <div class="trending-item-stats">
                <span>❤️ ${post.likes || 0}</span>
                <span>💬 ${post.commentCount || 0}</span>
                <span>👀 ${post.views || 0}</span>
            </div>
        </div>
    `).join('');
}

function scrollToPost(postId) {
    const postElement = document.querySelector(`[data-post-id="${postId}"]`);
    if (postElement) {
        postElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        postElement.classList.add('highlight');
        setTimeout(() => {
            postElement.classList.remove('highlight');
        }, 2000);
    }
}

function toggleTrending() {
    const trendingSection = document.getElementById('trendingSection');
    trendingVisible = !trendingVisible;
    trendingSection.style.display = trendingVisible ? 'block' : 'none';
    
    const toggleBtn = document.getElementById('toggleTrendingBtn');
    if (toggleBtn) {
        toggleBtn.textContent = trendingVisible ? '📊 Hide Trending' : '📊 Show Trending';
    }
}

// --- Poll Functions ---
async function voteInPoll(postId, optionIndex) {
    try {
        const postRef = doc(db, "posts", postId);
        await updateDoc(postRef, {
            [`poll.options.${optionIndex}.votes`]: increment(1),
            [`poll.totalVotes`]: increment(1),
            views: increment(1)
        });
        console.log("🐀 Vote recorded");
        showMessage("Vote recorded! 🗳️", "success");
    } catch (error) {
        console.error("🐀 Error voting:", error);
        showMessage("Failed to record vote", "error");
    }
}

function renderPoll(poll, postId) {
    if (!poll || !poll.question) return '';
    
    const totalVotes = poll.totalVotes || 0;
    
    let pollHtml = `<div class="poll-container">
        <div class="poll-question">${poll.question}</div>`;
    
    if (poll.options && poll.options.length > 0) {
        pollHtml += `<div class="poll-results">`;
        
        poll.options.forEach((option, index) => {
            const votes = option.votes || 0;
            const percentage = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
            
            pollHtml += `
                <div class="poll-result-bar" onclick="voteInPoll('${postId}', ${index})">
                    <div class="poll-result-fill" style="width: ${percentage}%"></div>
                    <div class="poll-result-text">${option.text} - ${votes} votes (${percentage}%)</div>
                </div>`;
        });
        
        pollHtml += `</div>
            <small class="poll-stats">
                Total votes: ${totalVotes} • Click options to vote
            </small>`;
    }
    
    pollHtml += `</div>`;
    return pollHtml;
}

// --- Post Actions ---
async function pinPost(postId) {
    try {
        const postRef = doc(db, "posts", postId);
        const post = allPosts.find(p => p.id === postId);
        const newPinnedState = !post.pinned;
        
        await updateDoc(postRef, { pinned: newPinnedState });
        showMessage(newPinnedState ? "Post pinned! 📌" : "Post unpinned", "success");
        console.log("🐀 Post pin status updated");
    } catch (error) {
        console.error("🐀 Error pinning post:", error);
        showMessage("Failed to pin post", "error");
    }
}

async function reportPost(postId, reason) {
    try {
        const reportsRef = collection(db, "reports");
        await addDoc(reportsRef, {
            postId,
            reason,
            timestamp: serverTimestamp(),
            userAgent: navigator.userAgent
        });
        
        const postRef = doc(db, "posts", postId);
        await updateDoc(postRef, {
            reported: true,
            reportCount: increment(1)
        });
        
        showMessage("Post reported. Thank you! 🚨", "success");
        console.log("🐀 Post reported");
    } catch (error) {
        console.error("🐀 Error reporting post:", error);
        showMessage("Failed to report post", "error");
    }
}

function showReportDialog(postId) {
    const reason = prompt("Why are you reporting this post?\n\n1. Inappropriate content\n2. Spam\n3. Misleading information\n4. Harassment\n5. Other\n\nPlease enter the number or describe the issue:");
    
    if (reason) {
        const reportReasons = {
            '1': 'Inappropriate content',
            '2': 'Spam',
            '3': 'Misleading information',
            '4': 'Harassment',
            '5': 'Other'
        };
        
        const finalReason = reportReasons[reason] || reason;
        reportPost(postId, finalReason);
    }
}

// --- Render Posts Function ---
function renderPosts(posts) {
    const feedContainer = document.getElementById("newsFeed");
    if (!feedContainer) {
        console.error("🐀 News feed container not found");
        return;
    }

    feedContainer.innerHTML = "";

    if (posts.length === 0) {
        feedContainer.innerHTML = `
            <div class="no-posts">
                <h3>No posts found 🐀</h3>
                <p>Try a different search term or add some news!</p>
            </div>
        `;
        return;
    }

    posts.forEach(({ id, ...post }) => {
        const postDiv = document.createElement("div");
        postDiv.classList.add("news");
        postDiv.setAttribute("data-post-id", id);
        
        // Add pinned class and badge
        if (post.pinned) {
            postDiv.classList.add("pinned");
            const pinBadge = document.createElement("div");
            pinBadge.classList.add("pin-badge");
            pinBadge.innerHTML = "📌 Pinned";
            postDiv.appendChild(pinBadge);
        }

        // User info section
        if (post.user) {
            const userInfo = document.createElement("div");
            userInfo.classList.add("user-info");
            
            const avatar = document.createElement("div");
            avatar.classList.add("user-avatar");
            avatar.textContent = post.user.name.charAt(0).toUpperCase();
            
            const userDetails = document.createElement("div");
            userDetails.classList.add("user-details");
            
            const userName = document.createElement("div");
            userName.classList.add("user-name");
            userName.textContent = post.user.name;
            
            const userHandle = document.createElement("div");
            userHandle.classList.add("user-handle");
            userHandle.textContent = post.user.handle ? `@${post.user.handle}` : 'Anonymous';
            
            userDetails.appendChild(userName);
            userDetails.appendChild(userHandle);
            userInfo.appendChild(avatar);
            userInfo.appendChild(userDetails);
            postDiv.appendChild(userInfo);
        }

        // Text content
        if (post.text) {
            const textEl = document.createElement("p");
            textEl.textContent = post.text;
            postDiv.appendChild(textEl);
        }

        // Poll content
        if (post.type === 'poll' && post.poll) {
            const pollHtml = renderPoll(post.poll, id);
            if (pollHtml) {
                const pollDiv = document.createElement("div");
                pollDiv.innerHTML = pollHtml;
                postDiv.appendChild(pollDiv);
            }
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

        // Action buttons
        const actions = document.createElement("div");
        actions.classList.add("like-section");

        // Like button
        const likeBtn = document.createElement("button");
        likeBtn.textContent = `❤️ Like (${post.likes || 0})`;
        likeBtn.classList.add("success-btn");
        likeBtn.addEventListener("click", async () => {
            try {
                await updateDoc(doc(db, "posts", id), { 
                    likes: increment(1),
                    views: increment(1)
                });
                console.log("🐀 Post liked");
            } catch (error) {
                console.error("🐀 Error liking post:", error);
            }
        });
        actions.appendChild(likeBtn);

        // Share button
        const shareBtn = document.createElement("button");
        shareBtn.textContent = "🔗 Share";
        shareBtn.classList.add("secondary-btn", "share-btn");
        shareBtn.addEventListener("click", () => {
            sharePost(id, post.text || 'Check out this post!');
        });
        actions.appendChild(shareBtn);

        // Pin button
        const pinBtn = document.createElement("button");
        pinBtn.textContent = post.pinned ? "📌 Unpin" : "📌 Pin";
        pinBtn.classList.add("warning-btn", "pin-btn");
        pinBtn.addEventListener("click", () => pinPost(id));
        actions.appendChild(pinBtn);

        // Report button
        const reportBtn = document.createElement("button");
        reportBtn.textContent = "🚨 Report";
        reportBtn.classList.add("danger-btn", "report-btn");
        reportBtn.addEventListener("click", () => showReportDialog(id));
        actions.appendChild(reportBtn);

        // Edit button
        const editBtn = document.createElement("button");
        editBtn.textContent = "✏️ Edit";
        editBtn.classList.add("secondary-btn");
        editBtn.addEventListener("click", async () => {
            const newText = prompt("Update post text:", post.text || "");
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

        // Comments Section
        const toggleBtn = document.createElement("button");
        toggleBtn.textContent = "🐀 Show Comments";
        toggleBtn.classList.add("secondary-btn");
        postDiv.appendChild(toggleBtn);

        const commentsSection = document.createElement("div");
        commentsSection.classList.add("comments-section");
        commentsSection.style.display = "none";
        commentsSection.innerHTML = `
            <div class="commentsList"></div>
            <div class="comment-input-section">
                <input type="text" placeholder="Write a comment..." class="commentInput">
                <button class="addCommentBtn success-btn">Post</button>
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
            let commentCount = 0;
            snapshot.forEach((commentDoc) => {
                commentCount++;
                const commentData = commentDoc.data();
                const commentEl = document.createElement("p");
                commentEl.classList.add("comment-item");
                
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
            
            // Update comment count
            if (commentCount !== post.commentCount) {
                updateDoc(doc(db, "posts", id), { commentCount }).catch(console.error);
            }
        });

        // Add comment functionality
        const addCommentBtn = commentsSection.querySelector(".addCommentBtn");
        const commentInput = commentsSection.querySelector(".commentInput");
        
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
                showMessage("Could not post comment", "error");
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

// --- Event Listeners ---
document.addEventListener("DOMContentLoaded", () => {
    const searchBtn = document.getElementById("searchBtn");
    const searchInput = document.getElementById("searchInput");
    const clearSearchBtn = document.getElementById("clearSearchBtn");

    if (searchBtn) {
        searchBtn.addEventListener("click", performSearch);
    }

    if (searchInput) {
        searchInput.addEventListener("keypress", (e) => {
            if (e.key === "Enter") {
                performSearch();
            }
        });
        
        let searchTimeout;
        searchInput.addEventListener("input", () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(performSearch, 300);
        });
    }

    if (clearSearchBtn) {
        clearSearchBtn.addEventListener("click", () => {
            if (searchInput) {
                searchInput.value = "";
            }
            renderFilteredPosts();
            console.log("🐀 Search cleared");
        });
    }

    // Filter tabs
    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            setFilter(tab.dataset.filter);
        });
    });

    // Check for direct post link
    const urlParams = new URLSearchParams(window.location.search);
    const postId = urlParams.get('post');
    if (postId) {
        setTimeout(() => scrollToPost(postId), 2000);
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
        
        const searchInput = document.getElementById("searchInput");
        if (!searchInput || !searchInput.value.trim()) {
            renderFilteredPosts();
        } else {
            performSearch();
        }
        
        // Update trending
        renderTrendingPosts();
        
        console.log(`🐀 Loaded ${allPosts.length} posts`);
    }, (error) => {
        console.error("🐀 Error loading posts:", error);
        const feedContainer = document.getElementById("newsFeed");
        if (feedContainer) {
            feedContainer.innerHTML = `
                <div class="error-message">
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
            likes: 0,
            views: 0,
            commentCount: 0,
            user: {
                name: "Chatpati Bot",
                handle: "chatpatibot"
            },
            type: "regular",
            priority: "normal"
        });

        console.log("🐀 Random cat added successfully!");
        showMessage("Random cat added! 🐱", "success");
        
    } catch (error) {
        console.error("🐀 Error adding random cat:", error);
        showMessage("Could not add a cat right now. Try again! 🐀", "error");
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
            }, 1000);
        }, 2000);
    }
});

// --- Export functions to global scope ---
window.addRandomCat = addRandomCat;
window.toggleTrending = toggleTrending;
window.closeShareModal = closeShareModal;
window.voteInPoll = voteInPoll;

// --- Initialize the app ---
console.log("🐀 Initializing Chatpati News...");
initRealtimePosts();