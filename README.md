# 📰 Chatpati News

An anonymous news-sharing platform where users can post updates, share images/videos, comment, vote in polls, and explore trending posts — all powered by **Firebase** and **Cloudinary**.

---

## ✨ Features

* 🔐 **Anonymous Posting** – share text, images, or videos without logging in.
* 🏷️ **Hashtags & Tags** – organize and search posts with tags.
* 💬 **Comments** – discuss posts in real-time.
* 📌 **Pin Posts** – highlight important posts at the top.
* 📊 **Polls** – create and vote in interactive polls.
* 🚩 **Report System** – report inappropriate or spammy posts.
* ❤️ **Likes & Views** – track popularity of posts.
* 📈 **Trending Section** – shows what’s hot using a custom score formula.
* 🔎 **Search & Filters** – search by text, tags, or user; filter by trending/recent/pinned.
* 🐱 **Random Cat Generator** – add a surprise cat post to the feed.
* 🎨 **Dark Mode + Splash Screen** – modern, user-friendly UI.
* ☁️ **Cloudinary Integration** – for image & video uploads.
* 🔥 **Firebase Firestore** – realtime database for posts, comments, and reports.

---

## 🚀 Tech Stack

* **Frontend:** HTML, CSS, JavaScript
* **Database:** Firebase Firestore
* **Storage:** Cloudinary (images & videos)
* **Hosting:** Firebase Hosting (or any static host)

---

## 📂 Project Structure

```
.
├── index.html       # Main feed page
├── submit.html      # Submit new post
├── feed.js          # Handles feed, likes, comments, reports, etc.
├── submit.js        # Handles new post submission & media upload
├── styles.css       # App styling
└── assets/          # Icons, logos, etc.
```

---

## ⚙️ Setup

1. **Clone the repo**

   ```bash
   git clone https://github.com/Krishna-147/chatpati-news.git
   cd chatpati-news
   ```

2. **Firebase Setup**

   * Create a Firebase project.
   * Enable **Firestore Database**.
   * Replace `firebaseConfig` in `feed.js` and `submit.js` with your own config.
   * Update Firestore **rules** (testing mode):

     ```js
     rules_version = '2';
     service cloud.firestore {
       match /databases/{database}/documents {
         match /{document=**} {
           allow read, write: if true;
         }
       }
     }
     ```

     *(⚠️ Open rules are unsafe — use only for testing!)*

3. **Cloudinary Setup**

   * Create a Cloudinary account.
   * Create an **unsigned upload preset**.
   * Replace the `cloud_name` and `upload_preset` in `submit.js`.

4. **Run locally**
   Just open `index.html` in a browser or serve with:

   ```bash
   npx serve
   ```

---

## 📸 Screenshots

*(i'll add some after deploying it — feed page, submit page, trending section, etc.)*

---

## 🛡️ Security Notes

* Current rules are **fully open** for testing.
* Before deploying, secure your Firestore rules (e.g., only allow edits/deletes from the post owner).
* Consider adding authentication in the future.

---

## 📌 Roadmap

* [ ] User authentication (Google/Email login)
* [ ] Safer Firestore security rules
* [ ] Admin dashboard for reports/moderation
* [ ] Notifications for comments/likes
* [ ] Mobile app (React Native / Flutter)

---

## 🤝 Contributing

Pull requests are welcome! If you have suggestions for new features or bug fixes, open an issue first to discuss.

---

## 📜 License

This project is open source under the **MIT License**.


