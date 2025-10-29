console.log("feed.js is running 🐀");
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getFirestore, collection, query, orderBy, where, limit,
    doc, updateDoc, deleteDoc, increment,
    addDoc, serverTimestamp, onSnapshot, arrayUnion, arrayRemove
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

// Get or create user ID for voting
function getUserId() {
    let userId = localStorage.getItem('chatpati_user_id');
    if (!userId) {
        userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('chatpati_user_id', userId);
    }
    return userId;
}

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
        animation: slideIn 0.3s ease;
    `;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = "0";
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
    
    if (navigator.share) {
        navigator.share({
            title: 'Chatpati News',
            text: postText,
            url: url
        }).catch(err => console.log('Error sharing:', err));
    } else {
        navigator.clipboard.writeText(url).then(() => {
            showMessage('Link copied to clipboard! 📋', 'success');
        }).catch(err => {
            showMessage('Could not copy link', 'error');
        });
    }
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
        const userMatch = post.userName && post.userName.toLowerCase().includes(searchTerm.replace('@', ''));
        const handleMatch = post.userHandle && post.userHandle.toLowerCase().includes(searchTerm.replace('@', ''));
        
        return textMatch || tagMatch || userMatch || handleMatch;
    });
    
    renderPosts(filteredPosts);
    console.log(`🐀 Search results: ${filteredPosts.length} posts found`);
}

function setFilter(filter) {
    currentFilter = filter;
    renderFilteredPosts();
}

function renderFilteredPosts() {
    let filteredPosts = [...allPosts];
    
    switch (currentFilter) {
        case 'pinned':
            filteredPosts = filteredPosts.filter(post => post.pinned);
            break;
        case 'polls':
            filteredPosts = filteredPosts.filter(post => post.postType === 'poll');
            break;
        case 'important':
            filteredPosts = filteredPosts.filter(post => post.priority === 'important' || post.priority === 'urgent');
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

// --- Poll Functions ---
async function voteInPoll(postId, optionIndex) {
    const userId = getUserId();
    
    try {
        const postRef = doc(db, "posts", postId);
        const post = allPosts.find(p => p.id === postId);
        
        if (!post || !post.pollOptions) {
            showMessage("Poll not found", "error");
            return;
        }
        
        // Check if user already voted
        const voters = post.voters || [];
        const hasVoted = voters.includes(userId);
        
        if (hasVoted && !post.allowMultipleVotes) {
            showMessage("You've already voted in this poll! 🗳️", "error");
            return;
        }
        
        // Update vote count
        const updatedOptions = [...post.pollOptions];
        updatedOptions[optionIndex].votes = (updatedOptions[optionIndex].votes || 0) + 1;
        
        await updateDoc(postRef, {
            pollOptions: updatedOptions,
            voters: arrayUnion(userId),
            views: increment(1)
        });
        
        console.log("🐀 Vote recorded");
        showMessage("Vote recorded! 🗳️", "success");
    } catch (error) {
        console.error("🐀 Error voting:", error);
        showMessage("Failed to record vote", "error");
    }
}

function renderPoll(post, postId) {
    if (!post.pollQuestion || !post.pollOptions) return '';
    
    const userId = getUserId();
    const voters = post.voters || [];
    const hasVoted = voters.includes(userId);
    const totalVotes = post.pollOptions.reduce((sum, opt) => sum + (opt.votes || 0), 0);
    
    let pollHtml = `<div class="poll-container" style="
        background: rgba(111, 177, 252, 0.1);
        padding: 20px;
        border-radius: 12px;
        margin: 15px 0;
        border: 2px solid rgba(111, 177, 252, 0.3);
    ">
        <div class="poll-question" style="
            font-size: 1.1rem;
            font-weight: 600;
            color: var(--primary-color);
            margin-bottom: 15px;
        ">📊 ${post.pollQuestion}</div>
        <div class="poll-options">`;
    
    post.pollOptions.forEach((option, index) => {
        const votes = option.votes || 0;
        const percentage = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
        
        pollHtml += `
            <div class="poll-option" 
                 onclick="voteInPoll('${postId}', ${index})"
                 style="
                    position: relative;
                    padding: 12px 15px;
                    margin: 8px 0;
                    border-radius: 8px;
                    background: white;
                    cursor: pointer;
                    overflow: hidden;
                    transition: all 0.3s ease;
                    border: 2px solid var(--border-light);
                 "
                 onmouseover="this.style.transform='translateX(4px)'"
                 onmouseout="this.style.transform='translateX(0)'">
                <div class="poll-fill" style="
                    position: absolute;
                    left: 0;
                    top: 0;
                    height: 100%;
                    width: ${percentage}%;
                    background: linear-gradient(90deg, rgba(111, 177, 252, 0.3), rgba(111, 177, 252, 0.1));
                    transition: width 0.5s ease;
                    z-index: 0;
                "></div>
                <div class="poll-text" style="
                    position: relative;
                    z-index: 1;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-weight: 500;
                ">
                    <span>${option.text}</span>
                    <span style="color: #2f2525ff; font-size: 0.9rem;">${votes} votes (${percentage}%)</span>
                </div>
            </div>`;
    });
    
    pollHtml += `</div>
        <div class="poll-footer" style="
            margin-top: 15px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 0.85rem;
            color: #888;
        ">
            <span>Total votes: ${totalVotes}</span>
            <span>${hasVoted ? '✅ You voted' : '🗳️ Click to vote'}</span>
        </div>
    </div>`;
    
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

// --- Get Priority Badge ---
function getPriorityBadge(priority) {
    if (!priority || priority === 'normal') return '';
    
    const badges = {
        'important': '<span class="priority-badge important" style="background: #ff9800; color: white; padding: 4px 10px; border-radius: 12px; font-size: 0.75rem; font-weight: 600; margin-left: 10px;">⚠️ Important</span>',
        'urgent': '<span class="priority-badge urgent" style="background: #f44336; color: white; padding: 4px 10px; border-radius: 12px; font-size: 0.75rem; font-weight: 600; margin-left: 10px;">🚨 Urgent</span>'
    };
    
    return badges[priority] || '';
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
            <div class="no-posts" style="
                background: #f8f9fa;
                border: 1px solid #e9ecef;
                border-radius: 16px;
                padding: 40px;
                text-align: center;
                color: #888;
                margin: 20px 0;
            ">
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
            postDiv.style.border = '2px solid var(--primary-color)';
        }

        // Priority and pinned badges at top
        if (post.pinned || post.priority) {
            const badgesDiv = document.createElement("div");
            badgesDiv.style.cssText = "display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;";
            
            if (post.pinned) {
                badgesDiv.innerHTML += '<span class="pin-badge" style="background: linear-gradient(45deg, var(--primary-color), var(--primary-hover)); color: white; padding: 4px 12px; border-radius: 12px; font-size: 0.75rem; font-weight: 600;">📌 Pinned</span>';
            }
            
            badgesDiv.innerHTML += getPriorityBadge(post.priority);
            postDiv.appendChild(badgesDiv);
        }

        // User info section with avatar
        const userInfo = document.createElement("div");
        userInfo.style.cssText = `
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 15px;
            padding-bottom: 12px;
            border-bottom: 1px solid var(--border-light);
        `;
        
        const avatar = document.createElement("div");
        avatar.style.cssText = `
            width: 45px;
            height: 45px;
            border-radius: 50%;
            background: linear-gradient(135deg, var(--primary-color), var(--secondary-color));
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: 700;
            font-size: 1.2rem;
            flex-shrink: 0;
        `;
        avatar.textContent = (post.userName || 'Anonymous').charAt(0).toUpperCase();
        
        const userDetails = document.createElement("div");
        userDetails.style.cssText = "flex: 1; min-width: 0;";
        
        const userName = document.createElement("div");
        userName.style.cssText = `
            font-weight: 600;
            font-size: 1rem;
            color: var(--text-light);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        `;
        userName.textContent = post.userName || 'Anonymous User';
        
        const userHandle = document.createElement("div");
        userHandle.style.cssText = `
            font-size: 0.85rem;
            color: #888;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        `;
        userHandle.textContent = post.userHandle ? `@${post.userHandle}` : 'Anonymous';
        
        userDetails.appendChild(userName);
        userDetails.appendChild(userHandle);
        userInfo.appendChild(avatar);
        userInfo.appendChild(userDetails);
        postDiv.appendChild(userInfo);

        // Text content
        if (post.text) {
            const textEl = document.createElement("p");
            textEl.textContent = post.text;
            textEl.style.cssText = "margin: 0 0 15px; line-height: 1.6; font-size: 1.05rem;";
            postDiv.appendChild(textEl);
        }

        // Poll content
        if (post.postType === 'poll' && post.pollQuestion) {
            const pollDiv = document.createElement("div");
            pollDiv.innerHTML = renderPoll(post, id);
            postDiv.appendChild(pollDiv);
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
            const tagsDiv = document.createElement("div");
            tagsDiv.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; margin: 15px 0;";
            
            post.tags.forEach(tag => {
                const tagSpan = document.createElement("span");
                tagSpan.className = "tag";
                tagSpan.textContent = `#${tag}`;
                tagsDiv.appendChild(tagSpan);
            });
            
            postDiv.appendChild(tagsDiv);
        }

        // Timestamp
        if (post.timestamp) {
            const timeEl = document.createElement("small");
            timeEl.classList.add("timestamp");
            
            try {
                if (post.timestamp.toDate) {
                    const date = post.timestamp.toDate();
                    const now = new Date();
                    const diffMs = now - date;
                    const diffMins = Math.floor(diffMs / 60000);
                    const diffHours = Math.floor(diffMs / 3600000);
                    const diffDays = Math.floor(diffMs / 86400000);
                    
                    if (diffMins < 1) {
                        timeEl.textContent = "Just now";
                    } else if (diffMins < 60) {
                        timeEl.textContent = `${diffMins} minute${diffMins !== 1 ? 's' : ''} ago`;
                    } else if (diffHours < 24) {
                        timeEl.textContent = `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
                    } else if (diffDays < 7) {
                        timeEl.textContent = `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
                    } else {
                        timeEl.textContent = date.toLocaleDateString();
                    }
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
        likeBtn.textContent = `❤️ ${post.likes || 0}`;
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
        shareBtn.classList.add("secondary-btn");
        shareBtn.addEventListener("click", () => {
            sharePost(id, post.text || 'Check out this post!');
        });
        actions.appendChild(shareBtn);

        // Pin button
        const pinBtn = document.createElement("button");
        pinBtn.textContent = post.pinned ? "📌 Unpin" : "📌 Pin";
        pinBtn.classList.add("secondary-btn");
        pinBtn.addEventListener("click", () => pinPost(id));
        actions.appendChild(pinBtn);

        // Report button
        const reportBtn = document.createElement("button");
        reportBtn.textContent = "🚨";
        reportBtn.classList.add("danger-btn");
        reportBtn.title = "Report post";
        reportBtn.addEventListener("click", () => showReportDialog(id));
        actions.appendChild(reportBtn);

        // Edit button
        const editBtn = document.createElement("button");
        editBtn.textContent = "✏️";
        editBtn.classList.add("secondary-btn");
        editBtn.title = "Edit post";
        editBtn.addEventListener("click", async () => {
            const newText = prompt("Update post text:", post.text || "");
            const newTags = prompt("Update tags (comma separated):", post.tags ? post.tags.join(", ") : "");
            
            if (newText !== null && newText !== post.text) {
                try {
                    await updateDoc(doc(db, "posts", id), {
                        text: newText.trim(),
                        tags: newTags ? newTags.split(",").map(t => t.trim()) : []
                    });
                    showMessage("Post updated! 🐀", "success");
                    console.log("🐀 Post updated");
                } catch (error) {
                    console.error("🐀 Error updating post:", error);
                    showMessage("Failed to update post", "error");
                }
            }
        });
        actions.appendChild(editBtn);

        // Delete button
        const delBtn = document.createElement("button");
        delBtn.textContent = "🗑️";
        delBtn.classList.add("danger-btn");
        delBtn.title = "Delete post";
        delBtn.addEventListener("click", async () => {
            if (confirm("Are you sure you want to delete this post? 🐀")) {
                try {
                    await deleteDoc(doc(db, "posts", id));
                    showMessage("Post deleted! 🐀", "success");
                    console.log("🐀 Post deleted");
                } catch (error) {
                    console.error("🐀 Error deleting post:", error);
                    showMessage("Failed to delete post", "error");
                }
            }
        });
        actions.appendChild(delBtn);

        postDiv.appendChild(actions);

        // Comments Section
        const toggleBtn = document.createElement("button");
        toggleBtn.textContent = `💬 Comments ${post.commentCount ? `(${post.commentCount})` : ''}`;
        toggleBtn.classList.add("secondary-btn");
        toggleBtn.style.marginTop = "10px";
        postDiv.appendChild(toggleBtn);

        const commentsSection = document.createElement("div");
        commentsSection.classList.add("comments-section");
        commentsSection.style.display = "none";
        commentsSection.innerHTML = `
            <div class="commentsList"></div>
            <div class="comment-input-section" style="display: flex; gap: 10px; align-items: center;">
                <input type="text" placeholder="Write a comment..." class="commentInput" style="flex: 1;">
                <button class="addCommentBtn success-btn">Post</button>
            </div>
        `;
        postDiv.appendChild(commentsSection);

        // Toggle comments visibility
        toggleBtn.addEventListener("click", () => {
            if (commentsSection.style.display === "none") {
                commentsSection.style.display = "block";
                toggleBtn.textContent = `💬 Hide Comments ${post.commentCount ? `(${post.commentCount})` : ''}`;
            } else {
                commentsSection.style.display = "none";
                toggleBtn.textContent = `💬 Comments ${post.commentCount ? `(${post.commentCount})` : ''}`;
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
                commentEl.style.cssText = `
                    background: #de4e68ff;
                    padding: 10px;
                    border-radius: 10px;
                    margin: 8px 0;
                    font-size: 0.9rem;
                `;
                
                let timeStr = "";
                try {
                    if (commentData.timestamp?.toDate) {
                        const date = commentData.timestamp.toDate();
                        const now = new Date();
                        const diffMins = Math.floor((now - date) / 60000);
                        if (diffMins < 60) {
                            timeStr = `${diffMins}m ago`;
                        } else {
                            timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        }
                    }
                } catch (error) {
                    console.error("🐀 Error formatting comment timestamp:", error);
                }
                
                commentEl.innerHTML = `<strong>🐀 Anonymous:</strong> ${commentData.text}${timeStr ? ` <small style="color: #888;">(${timeStr})</small>` : ''}`;
                commentsList.appendChild(commentEl);
            });
            
            // Update comment count
            if (commentCount !== post.commentCount) {
                updateDoc(doc(db, "posts", id), { commentCount }).catch(console.error);
            }
            
            // Update button text
            toggleBtn.textContent = commentsSection.style.display === "none" 
                ? `💬 Comments ${commentCount ? `(${commentCount})` : ''}`
                : `💬 Hide Comments ${commentCount ? `(${commentCount})` : ''}`;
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

    // Check for direct post link
    const urlParams = new URLSearchParams(window.location.search);
    const postId = urlParams.get('post');
    if (postId) {
        setTimeout(() => {
            const postElement = document.querySelector(`[data-post-id="${postId}"]`);
            if (postElement) {
                postElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                postElement.style.border = '3px solid var(--primary-color)';
                setTimeout(() => {
                    postElement.style.border = '';
                }, 3000);
            }
        }, 2000);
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
            text: "Here's a random cat for you! 🐱",
            userName: "Chatpati Bot",
            userHandle: "chatpatibot",
            media: catUrl,
            mediaType: "image",
            tags: ["cat", "random", "fun"],
            timestamp: serverTimestamp(),
            likes: 0,
            views: 0,
            commentCount: 0,
            postType: "regular",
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
window.voteInPoll = voteInPoll;

// --- Initialize the app ---
console.log("🐀 Initializing Chatpati News...");
initRealtimePosts();