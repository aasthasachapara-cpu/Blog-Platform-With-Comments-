const state = {
  user: null,
  authMode: "login",
  editingPost: null,
};

const sessionEl = document.querySelector("#session");
const authPanel = document.querySelector("#authPanel");
const editorPanel = document.querySelector("#editorPanel");
const authForm = document.querySelector("#authForm");
const authSubmit = document.querySelector("#authSubmit");
const postForm = document.querySelector("#postForm");
const postTitle = document.querySelector("#postTitle");
const postContent = document.querySelector("#postContent");
const editorTitle = document.querySelector("#editorTitle");
const cancelEdit = document.querySelector("#cancelEdit");
const postsEl = document.querySelector("#posts");
const statusEl = document.querySelector("#status");
const template = document.querySelector("#postTemplate");

const localStore = {
  dbKey: "blog-platform-db",
  sessionKey: "blog-platform-session",
  read() {
    return JSON.parse(localStorage.getItem(this.dbKey)) || {
      users: [],
      posts: [],
      comments: [],
      ids: { user: 1, post: 1, comment: 1 },
    };
  },
  write(db) {
    localStorage.setItem(this.dbKey, JSON.stringify(db));
  },
  currentUser(db = this.read()) {
    const userId = Number(localStorage.getItem(this.sessionKey));
    return db.users.find((user) => user.id === userId) || null;
  },
  setSession(user) {
    if (user) localStorage.setItem(this.sessionKey, String(user.id));
    else localStorage.removeItem(this.sessionKey);
  },
};

async function api(path, options = {}) {
  try {
    const response = await fetch(path, {
      headers: { "Content-Type": "application/json", ...options.headers },
      ...options,
    });
    const contentType = response.headers.get("Content-Type") || "";
    if (!contentType.includes("application/json")) {
      const error = new Error("API returned a non-JSON response");
      error.useLocalApi = true;
      throw error;
    }
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Request failed");
    }
    return payload;
  } catch (error) {
    if (error.useLocalApi || error instanceof TypeError) {
      return localApi(path, options);
    }
    throw error;
  }
}

function requestBody(options) {
  return options.body ? JSON.parse(options.body) : {};
}

function publicUser(user) {
  return user ? { id: user.id, username: user.username } : null;
}

function requireLocalUser(db) {
  const user = localStore.currentUser(db);
  if (!user) throw new Error("Authentication required");
  return user;
}

function localPostPayload(db, post) {
  const author = db.users.find((user) => user.id === post.author_id);
  const commentCount = db.comments.filter((comment) => comment.post_id === post.id).length;
  return {
    ...post,
    author: author ? author.username : "Unknown",
    comment_count: commentCount,
  };
}

async function localApi(path, options = {}) {
  const method = options.method || "GET";
  const body = requestBody(options);
  const db = localStore.read();
  const parts = path.split("/").filter(Boolean);

  if (path === "/api/me" && method === "GET") {
    return { user: publicUser(localStore.currentUser(db)) };
  }

  if (path === "/api/register" && method === "POST") {
    const username = (body.username || "").trim();
    const password = body.password || "";
    if (username.length < 3 || password.length < 6) {
      throw new Error("Username must be at least 3 characters and password at least 6 characters");
    }
    if (db.users.some((user) => user.username.toLowerCase() === username.toLowerCase())) {
      throw new Error("Username already exists");
    }
    const user = {
      id: db.ids.user++,
      username,
      password,
      created_at: new Date().toISOString(),
    };
    db.users.push(user);
    localStore.write(db);
    localStore.setSession(user);
    return { user: publicUser(user) };
  }

  if (path === "/api/login" && method === "POST") {
    const username = (body.username || "").trim();
    const user = db.users.find((item) => item.username === username && item.password === body.password);
    if (!user) throw new Error("Invalid username or password");
    localStore.setSession(user);
    return { user: publicUser(user) };
  }

  if (path === "/api/logout" && method === "POST") {
    localStore.setSession(null);
    return { ok: true };
  }

  if (path === "/api/posts" && method === "GET") {
    return db.posts
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((post) => localPostPayload(db, post));
  }

  if (path === "/api/posts" && method === "POST") {
    const user = requireLocalUser(db);
    const title = (body.title || "").trim();
    const content = (body.content || "").trim();
    if (!title || !content) throw new Error("Title and content are required");
    const now = new Date().toISOString();
    const post = {
      id: db.ids.post++,
      title,
      content,
      author_id: user.id,
      created_at: now,
      updated_at: now,
    };
    db.posts.push(post);
    localStore.write(db);
    return { id: post.id };
  }

  if (parts[0] === "api" && parts[1] === "posts" && parts[2]) {
    const postId = Number(parts[2]);
    const post = db.posts.find((item) => item.id === postId);
    if (!post) throw new Error("Post not found");

    if (parts.length === 3 && method === "GET") {
      const comments = db.comments
        .filter((comment) => comment.post_id === postId)
        .map((comment) => ({
          ...comment,
          author: db.users.find((user) => user.id === comment.author_id)?.username || "Unknown",
        }));
      return { ...localPostPayload(db, post), comments };
    }

    if (parts.length === 3 && method === "PUT") {
      const user = requireLocalUser(db);
      if (post.author_id !== user.id) throw new Error("You can only edit your own posts");
      post.title = (body.title || "").trim();
      post.content = (body.content || "").trim();
      if (!post.title || !post.content) throw new Error("Title and content are required");
      post.updated_at = new Date().toISOString();
      localStore.write(db);
      return { ok: true };
    }

    if (parts.length === 3 && method === "DELETE") {
      const user = requireLocalUser(db);
      if (post.author_id !== user.id) throw new Error("You can only delete your own posts");
      db.posts = db.posts.filter((item) => item.id !== postId);
      db.comments = db.comments.filter((comment) => comment.post_id !== postId);
      localStore.write(db);
      return { ok: true };
    }

    if (parts.length === 4 && parts[3] === "comments" && method === "POST") {
      const user = requireLocalUser(db);
      const commentBody = (body.body || "").trim();
      if (!commentBody) throw new Error("Comment cannot be empty");
      db.comments.push({
        id: db.ids.comment++,
        body: commentBody,
        post_id: postId,
        author_id: user.id,
        created_at: new Date().toISOString(),
      });
      localStore.write(db);
      return { ok: true };
    }
  }

  throw new Error("Route not found");
}

function setStatus(message) {
  statusEl.textContent = message;
  if (message) {
    setTimeout(() => {
      if (statusEl.textContent === message) statusEl.textContent = "";
    }, 3500);
  }
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function updateSession() {
  authPanel.classList.toggle("hidden", Boolean(state.user));
  editorPanel.classList.toggle("hidden", !state.user);
  if (!state.user) {
    sessionEl.replaceChildren(document.createTextNode("Guest"));
    return;
  }
  const label = document.createElement("span");
  label.textContent = `Signed in as ${state.user.username}`;
  const logoutButton = document.createElement("button");
  logoutButton.className = "secondary";
  logoutButton.textContent = "Logout";
  sessionEl.replaceChildren(label, logoutButton);
  logoutButton.addEventListener("click", async () => {
    await api("/api/logout", { method: "POST" });
    state.user = null;
    resetEditor();
    updateSession();
    await loadPosts();
  });
}

function resetEditor() {
  state.editingPost = null;
  editorTitle.textContent = "Create post";
  postForm.reset();
  cancelEdit.classList.add("hidden");
}

async function loadMe() {
  const payload = await api("/api/me");
  state.user = payload.user;
  updateSession();
}

async function loadPosts() {
  const posts = await api("/api/posts");
  postsEl.innerHTML = "";
  if (posts.length === 0) {
    postsEl.innerHTML = '<p class="meta">No posts yet. Sign in and publish the first one.</p>';
    return;
  }
  posts.forEach(renderPost);
}

function renderPost(post) {
  const node = template.content.cloneNode(true);
  const article = node.querySelector(".post");
  article.querySelector("h3").textContent = post.title;
  article.querySelector(".meta").textContent = `By ${post.author} - ${formatDate(post.created_at)}`;
  article.querySelector(".content").textContent = post.content;
  const toggle = article.querySelector(".comments-toggle");
  toggle.textContent = `${post.comment_count} comment${post.comment_count === 1 ? "" : "s"}`;

  const ownerActions = article.querySelector(".owner-actions");
  if (state.user && state.user.id === post.author_id) {
    ownerActions.classList.remove("hidden");
    article.querySelector(".edit").addEventListener("click", () => startEdit(post));
    article.querySelector(".delete").addEventListener("click", () => deletePost(post.id));
  }

  toggle.addEventListener("click", () => openComments(article, post.id));
  article.querySelector(".comment-form").addEventListener("submit", (event) => submitComment(event, post.id, article));
  postsEl.appendChild(node);
}

async function renderComments(article, postId) {
  const listEl = article.querySelector(".comment-list");
  const post = await api(`/api/posts/${postId}`);
  listEl.innerHTML = "";
  if (post.comments.length === 0) {
    const empty = document.createElement("p");
    empty.className = "meta";
    empty.textContent = "No comments yet.";
    listEl.appendChild(empty);
  } else {
    post.comments.forEach((comment) => {
      const item = document.createElement("div");
      const author = document.createElement("strong");
      const body = document.createElement("span");
      item.className = "comment";
      author.textContent = comment.author;
      body.textContent = comment.body;
      item.append(author, body);
      listEl.appendChild(item);
    });
  }
  article.querySelector(".comment-form").classList.toggle("hidden", !state.user);
}

async function openComments(article, postId) {
  const commentsEl = article.querySelector(".comments");
  commentsEl.classList.toggle("hidden");
  if (commentsEl.classList.contains("hidden")) return;
  await renderComments(article, postId);
}

function startEdit(post) {
  state.editingPost = post.id;
  editorTitle.textContent = "Edit post";
  postTitle.value = post.title;
  postContent.value = post.content;
  cancelEdit.classList.remove("hidden");
  postTitle.focus();
}

async function deletePost(postId) {
  if (!confirm("Delete this post?")) return;
  await api(`/api/posts/${postId}`, { method: "DELETE" });
  setStatus("Post deleted");
  await loadPosts();
}

async function submitComment(event, postId, article) {
  event.preventDefault();
  const input = event.currentTarget.querySelector("input");
  await api(`/api/posts/${postId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body: input.value }),
  });
  input.value = "";
  setStatus("Comment added");
  article.querySelector(".comments").classList.remove("hidden");
  await renderComments(article, postId);
  await loadPosts();
}

document.querySelectorAll("[data-auth-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    state.authMode = button.dataset.authTab;
    document.querySelectorAll("[data-auth-tab]").forEach((tab) => tab.classList.toggle("active", tab === button));
    authSubmit.textContent = state.authMode === "login" ? "Login" : "Create account";
  });
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    username: document.querySelector("#username").value,
    password: document.querySelector("#password").value,
  };
  try {
    const result = await api(`/api/${state.authMode}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.user = result.user;
    authForm.reset();
    updateSession();
    await loadPosts();
  } catch (error) {
    setStatus(error.message);
  }
});

postForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    title: postTitle.value,
    content: postContent.value,
  };
  const path = state.editingPost ? `/api/posts/${state.editingPost}` : "/api/posts";
  const method = state.editingPost ? "PUT" : "POST";
  try {
    await api(path, { method, body: JSON.stringify(payload) });
    setStatus(state.editingPost ? "Post updated" : "Post published");
    resetEditor();
    await loadPosts();
  } catch (error) {
    setStatus(error.message);
  }
});

cancelEdit.addEventListener("click", resetEditor);

loadMe()
  .then(loadPosts)
  .catch((error) => setStatus(error.message));
