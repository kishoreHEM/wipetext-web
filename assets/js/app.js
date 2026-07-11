/**
 * WipeText Web Companion v2 — Application Controller
 * ====================================================
 * Handles:
 *  - Landing page marketing interactions (download dropdown, hamburger menu)
 *  - QR auth modal flow (ephemeral session, QR generation, pairing)
 *  - 3-column companion app (contact list, chat, presence, typing)
 *  - Voice & video call overlays (WebRTC)
 *  - Mobile sync (WEB_SESSION_SYNC handler)
 */

// ═══════════════════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════════════════
let SERVER_URL = 'wss://wipetext-backend-production.up.railway.app';
if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    // Default to production backend for testing, or swap to ws://localhost:5500 for local backend development
    SERVER_URL = 'wss://wipetext-backend-production.up.railway.app';
}

// ═══════════════════════════════════════════════════════════════════════
// RUNTIME STATE
// ═══════════════════════════════════════════════════════════════════════
let client = null;
let myRealPeerId = localStorage.getItem('wipetext_web_real_peer_id');

// Companion state
let contacts = [];       // [{ id, label }]
let profile  = {};       // { peerId, displayName, bio }
let presenceMap = {};    // { peerId: 'online'|'offline' }
let conversations = {};  // { peerId: { messages:[], unread:0 } }
let activePeer = null;   // currently open conversation peer ID

// Call state
let callTimerInterval = null;
let callStartTime = null;
let localStream = null;
let remoteStream = null;
let peerConnection = null;
let activeCallPeerId = null;
let activeCallType = 'voice'; // 'voice' | 'video'
let activeRoomId = null;

// Ringtone
let ringtoneInterval = null;

// ═══════════════════════════════════════════════════════════════════════
// DOM REFS — LANDING PAGE
// ═══════════════════════════════════════════════════════════════════════
const landingPage        = () => document.getElementById('landing-page');
const loginNavBtn        = () => document.getElementById('login-nav-btn');
const heroWebBtn         = () => document.getElementById('hero-web-btn');
const heroDownloadBtn    = () => document.getElementById('hero-download-btn');
const downloadTriggerBtn = () => document.getElementById('download-trigger-btn');
const downloadDropdown   = () => document.getElementById('download-dropdown');
const menuToggleBtn      = () => document.getElementById('menu-toggle-btn');
const navLinks           = () => document.getElementById('nav-links');

// DOM REFS — QR MODAL
const authOverlay        = () => document.getElementById('auth-view');
const authCancelBtn      = () => document.getElementById('auth-cancel-btn');
const authCancelBtnBot   = () => document.getElementById('auth-cancel-btn-bottom');
const qrTarget           = () => document.getElementById('qrcode-target');
const qrSpinner          = () => document.getElementById('qr-loading-spinner');
const authStatusText     = () => document.getElementById('auth-status-text');

// DOM REFS — COMPANION APP
const companionApp       = () => document.getElementById('companion-app');
const contactList        = () => document.getElementById('contact-list');
const listEmptyState     = () => document.getElementById('list-empty-state');
const chatSearchInput    = () => document.getElementById('chat-search-input');
const chatsBadge         = () => document.getElementById('chats-badge');

// Sidebar nav
const sidebarBtns        = () => document.querySelectorAll('.sidebar-btn[data-tab]');
const tabPanels          = () => document.querySelectorAll('.tab-panel');

// Chat panel
const chatEmptyState     = () => document.getElementById('chat-empty-state');
const chatView           = () => document.getElementById('chat-view');
const chatAvatar         = () => document.getElementById('chat-avatar');
const chatPeerName       = () => document.getElementById('chat-peer-name');
const chatStatusDot      = () => document.getElementById('chat-status-dot');
const chatStatusText     = () => document.getElementById('chat-status-text');
const messageBody        = () => document.getElementById('message-body');
const sessionStartBanner = () => document.getElementById('session-start-banner');
const typingIndicator    = () => document.getElementById('typing-indicator');
const typingLabel        = () => document.getElementById('typing-label');
const composerWaiting    = () => document.getElementById('composer-waiting');
const composerStatusText = () => document.getElementById('composer-status-text');
const composerRow        = () => document.getElementById('composer-row');
const messageInput       = () => document.getElementById('message-input');
const sendBtn            = () => document.getElementById('send-btn');
const voiceCallBtn       = () => document.getElementById('voice-call-btn');
const videoCallBtn       = () => document.getElementById('video-call-btn');

// Profile, devices
const profileAvatarLg    = () => document.getElementById('profile-avatar-lg');
const profileDisplayName = () => document.getElementById('profile-display-name');
const profilePeerId      = () => document.getElementById('profile-peer-id');
const profileBio         = () => document.getElementById('profile-bio');
const deviceBrowserLabel = () => document.getElementById('device-browser-label');
const deviceLinkedTime   = () => document.getElementById('device-linked-time');
const lastSyncLabel      = () => document.getElementById('last-sync-label');

// Unlink buttons
const unlinkBtn          = () => document.getElementById('unlink-btn');
const settingsUnlinkBtn  = () => document.getElementById('settings-unlink-btn');
const settingsUnlinkBtn2 = () => document.getElementById('settings-unlink-btn-2');

// Incoming call banner
const incomingCallBanner = () => document.getElementById('incoming-call-banner');
const icCallerName       = () => document.getElementById('ic-caller-name');
const icCallType         = () => document.getElementById('ic-call-type');
const icAvatar           = () => document.getElementById('ic-avatar');
const acceptIncomingBtn  = () => document.getElementById('accept-incoming-btn');
const rejectIncomingBtn  = () => document.getElementById('reject-incoming-btn');

// Voice call overlay
const callOverlay        = () => document.getElementById('call-overlay');
const coAvatar           = () => document.getElementById('co-avatar');
const coPeerName         = () => document.getElementById('co-peer-name');
const coStatusText       = () => document.getElementById('co-status-text');
const callTimer          = () => document.getElementById('call-timer');
const coMuteBtn          = () => document.getElementById('co-mute-btn');
const coEndBtn           = () => document.getElementById('co-end-btn');
const coSpeakerBtn       = () => document.getElementById('co-speaker-btn');

// Video call overlay
const videoOverlay       = () => document.getElementById('video-overlay');
const remoteVideo        = () => document.getElementById('remote-video');
const localVideo         = () => document.getElementById('local-video');
const videoPeerName      = () => document.getElementById('video-peer-name');
const videoTimerEl       = () => document.getElementById('video-timer');
const vcMuteBtn          = () => document.getElementById('vc-mute-btn');
const vcCamBtn           = () => document.getElementById('vc-cam-btn');
const vcEndBtn           = () => document.getElementById('vc-end-btn');
const vcFullscreenBtn    = () => document.getElementById('vc-fullscreen-btn');

// ═══════════════════════════════════════════════════════════════════════
// BOOT
// ═══════════════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    wireMarketingUI();
    wireCompanionUI();

    if (myRealPeerId) {
        bootCompanionApp(myRealPeerId);
    }
    // else: landing page is shown by default
});

// ═══════════════════════════════════════════════════════════════════════
// MARKETING / LANDING PAGE
// ═══════════════════════════════════════════════════════════════════════
function wireMarketingUI() {
    // Open QR modal
    [loginNavBtn(), heroWebBtn()].forEach(btn => {
        if (btn) btn.addEventListener('click', openAuthModal);
    });

    // Cancel QR modal
    [authCancelBtn(), authCancelBtnBot()].forEach(btn => {
        if (btn) btn.addEventListener('click', closeAuthModal);
    });

    // Close on Escape
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeAuthModal();
    });

    // Download dropdown
    const trigger = downloadTriggerBtn();
    const dropdown = downloadDropdown();
    if (trigger && dropdown) {
        trigger.addEventListener('click', e => {
            e.stopPropagation();
            dropdown.classList.toggle('active');
        });
        document.addEventListener('click', e => {
            if (!dropdown.contains(e.target) && e.target !== trigger) {
                dropdown.classList.remove('active');
            }
        });
    }

    // Hero download
    const heroBtn = heroDownloadBtn();
    if (heroBtn && trigger) heroBtn.addEventListener('click', () => trigger.click());

    // Hamburger
    const menuBtn = menuToggleBtn();
    const links   = navLinks();
    if (menuBtn && links) {
        menuBtn.addEventListener('click', () => {
            links.classList.toggle('active');
        });
    }
}

let _tempClient = null;
let _qrCodeInstance = null;

function openAuthModal() {
    if (myRealPeerId) {
        // Already authenticated — show app directly
        bootCompanionApp(myRealPeerId);
        return;
    }
    authOverlay().classList.remove('hidden');
    if (authStatusText()) authStatusText().textContent = 'Waiting for device scan…';

    // Generate ephemeral session token
    const tempId = `temp-web-${Math.floor(100000 + Math.random() * 900000)}`;

    // Clear previous QR
    const qrBox = qrTarget();
    if (qrBox) qrBox.innerHTML = '';

    // Show spinner briefly, then render QR
    if (qrSpinner()) qrSpinner().classList.remove('hidden');

    setTimeout(() => {
        if (qrSpinner()) qrSpinner().classList.add('hidden');
        if (qrBox) {
            _qrCodeInstance = new QRCode(qrBox, {
                text: `wipetext://link-device/${tempId}`,
                width: 192,
                height: 192,
                colorDark: '#0B0F12',
                colorLight: '#ffffff',
                correctLevel: QRCode.CorrectLevel.H,
            });
        }
    }, 600);

    // Connect ephemeral temp session to the signaling server
    _tempClient = new WipetextSocketClient(SERVER_URL);
    _tempClient.init(tempId);

    // Intercept LINK_SESSION_AUTHORIZED
    const origHandler = _tempClient.handleIncomingEvent.bind(_tempClient);
    _tempClient.handleIncomingEvent = (data) => {
        if (data.type === 'LINK_SESSION_AUTHORIZED') {
            const realPeerId = data.data?.realPeerId;
            if (realPeerId) {
                localStorage.setItem('wipetext_web_real_peer_id', realPeerId);
                myRealPeerId = realPeerId;

                // Update status text
                if (authStatusText()) authStatusText().textContent = 'Linked! Loading your workspace…';

                setTimeout(() => {
                    closeAuthModal();
                    bootCompanionApp(realPeerId);
                }, 800);
            }
        } else {
            origHandler(data);
        }
    };
}

function closeAuthModal() {
    authOverlay().classList.add('hidden');
    if (_tempClient) {
        try { _tempClient.ws?.close(); } catch (_) {}
        _tempClient = null;
    }
    const qrBox = qrTarget();
    if (qrBox) qrBox.innerHTML = '';
    if (qrSpinner()) qrSpinner().classList.add('hidden');
}

// ═══════════════════════════════════════════════════════════════════════
// COMPANION APP BOOT
// ═══════════════════════════════════════════════════════════════════════
function bootCompanionApp(peerId) {
    // Hide landing, show companion
    const lp = landingPage();
    if (lp) lp.classList.add('hidden');
    const app = companionApp();
    if (app) app.classList.remove('hidden');

    // Detect browser/OS for device panel
    detectDeviceInfo();

    // Link time
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (deviceLinkedTime()) deviceLinkedTime().textContent = timeStr;

    // Profile fallback
    profile.peerId = peerId;
    renderProfile();

    // Boot socket
    client = new WipetextSocketClient(SERVER_URL);
    client.init(`${peerId}/web`);
    bindSocketListeners();

    // Start last-sync ticker
    startSyncTicker();
}

function detectDeviceInfo() {
    const ua = navigator.userAgent;
    let browser = 'Browser';
    let os = 'Desktop';
    if (/Chrome/.test(ua) && !/Edge/.test(ua)) browser = 'Chrome';
    else if (/Firefox/.test(ua)) browser = 'Firefox';
    else if (/Safari/.test(ua)) browser = 'Safari';
    else if (/Edge/.test(ua)) browser = 'Edge';
    if (/Mac/.test(ua)) os = 'macOS';
    else if (/Win/.test(ua)) os = 'Windows';
    else if (/Linux/.test(ua)) os = 'Linux';
    if (deviceBrowserLabel()) deviceBrowserLabel().textContent = `${browser} · ${os}`;
}

let _lastSyncDate = Date.now();
function startSyncTicker() {
    setInterval(() => {
        const diff = Math.floor((Date.now() - _lastSyncDate) / 1000);
        let label = 'A few seconds ago';
        if (diff >= 60) label = `${Math.floor(diff / 60)}m ago`;
        if (lastSyncLabel()) lastSyncLabel().textContent = label;
    }, 5000);
}

// ═══════════════════════════════════════════════════════════════════════
// SOCKET LISTENERS
// ═══════════════════════════════════════════════════════════════════════
function bindSocketListeners() {
    // Presence changed
    client.onPresenceChanged = (peerId, online) => {
        presenceMap[peerId] = online ? 'online' : 'offline';
        refreshContactPresence(peerId, online);
        if (activePeer === peerId) updateChatHeaderPresence(peerId);
    };

    // Bulk presence
    client.onBulkPresenceResult = (map) => {
        Object.keys(map).forEach(id => {
            presenceMap[id] = map[id] ? 'online' : 'offline';
        });
        renderContactList();
    };

    // Incoming chat request
    client.onIncomingRequest = (fromPeerId) => {
        // Accept automatically (browser companion mirrors mobile behaviour)
        client.acceptChatRequest(fromPeerId);
    };

    // Room established
    client.onRoomEstablished = (roomId, participants) => {
        activeRoomId = roomId;
        const remotePeer = participants?.find(p => p !== profile.peerId);
        if (remotePeer && remotePeer !== activePeer) {
            openConversation(remotePeer);
        }
        // Show inline chip while E2E keys are derived
        setComposerState('connecting');
        showComposerChip('connecting', 'Securing channel — keys being derived…');
    };

    // E2E ready — enable composer and flush any queued message
    client.onE2EReady = () => {
        setComposerState('ready');
        showSessionBanner();

        // Mark all queued messages in this conversation as sent
        if (activePeer && conversations[activePeer]) {
            conversations[activePeer].messages.forEach(m => {
                if (m.queued) delete m.queued;
            });
            renderMessages(activePeer);
        }

        // Auto-send the message the user typed while the session was connecting
        if (_pendingMsg && client && activeRoomId) {
            client.sendTextMessage(JSON.stringify(_pendingMsg));
            _pendingMsg = null;
            _lastSyncDate = Date.now();
        }
    };

    // Message received
    client.onMessageReceived = (plaintext) => {
        let parsed;
        try { parsed = JSON.parse(plaintext); } catch (_) { parsed = { type: 'text', content: plaintext }; }
        const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const senderId = parsed.senderId || (activePeer || 'unknown');
        appendMessage(senderId, { ...parsed, timestamp: ts, direction: 'incoming' });
        _lastSyncDate = Date.now();
    };

    // Room purged — reset all session state
    client.onRoomPurged = () => {
        activeRoomId = null;
        _sessionStarted = false;
        _pendingMsg = null;
        setComposerState('pending');
        appendSystemMessage('Session ended. All messages permanently wiped.');
    };

    // WEB_SESSION_SYNC — mobile pushes contacts + profile
    const origHandler = client.handleIncomingEvent.bind(client);
    client.handleIncomingEvent = (data) => {
        if (data.type === 'WEB_SESSION_SYNC') {
            handleMobileSync(data);
        } else if (data.type === 'TYPING_STATUS') {
            handleTypingStatus(data);
        } else if (data.type === 'CALL_OFFER_RECEIVED') {
            handleIncomingCall(data);
        } else if (data.type === 'CALL_ANSWER_RECEIVED') {
            handleCallAnswer(data);
        } else if (data.type === 'ICE_CANDIDATE_RECEIVED') {
            handleIceCandidate(data);
        } else if (data.type === 'CALL_ENDED') {
            terminateCall();
        } else if (data.type === 'WEB_SESSION_REVOKED') {
            handleRevoke();
        } else {
            origHandler(data);
        }
    };
}

// ═══════════════════════════════════════════════════════════════════════
// MOBILE SYNC HANDLER
// ═══════════════════════════════════════════════════════════════════════
function handleMobileSync(data) {
    _lastSyncDate = Date.now();

    // Update profile
    if (data.profile) {
        profile = { ...profile, ...data.profile };
        renderProfile();
    }

    // MERGE contacts — preserve manually-added ones, sync from mobile on top
    if (Array.isArray(data.contacts)) {
        data.contacts.forEach(c => {
            if (!contacts.find(x => x.id === c.id)) {
                contacts.push(c);
            } else {
                // Update label if mobile has a better one
                const existing = contacts.find(x => x.id === c.id);
                if (!existing.label && c.label) existing.label = c.label;
            }
            if (!conversations[c.id]) conversations[c.id] = { messages: [], unread: 0 };
        });
        renderContactList();

        // Fetch presence for all contacts
        if (client && contacts.length > 0) {
            client.checkBulkPresence(contacts.map(c => c.id));
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════
// COMPANION UI WIRING
// ═══════════════════════════════════════════════════════════════════════
function wireCompanionUI() {
    // Sidebar tab switching
    document.addEventListener('click', e => {
        const btn = e.target.closest('.sidebar-btn[data-tab]');
        if (!btn) return;
        const tab = btn.dataset.tab;
        document.querySelectorAll('.sidebar-btn[data-tab]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
        const panel = document.getElementById(`panel-${tab}`);
        if (panel) panel.classList.remove('hidden');
    });

    // Search
    const si = chatSearchInput();
    if (si) si.addEventListener('input', e => filterContacts(e.target.value));

    // Send message
    const sb = sendBtn();
    if (sb) sb.addEventListener('click', sendMessage);

    const mi = messageInput();
    if (mi) {
        mi.addEventListener('keypress', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
        mi.addEventListener('input', handleTyping);
    }

    // Voice call
    const vcBtn = voiceCallBtn();
    if (vcBtn) vcBtn.addEventListener('click', () => initiateCall('voice'));

    // Video call
    const vidBtn = videoCallBtn();
    if (vidBtn) vidBtn.addEventListener('click', () => initiateCall('video'));

    // Call controls
    wireCallControls();

    // Unlink buttons
    [unlinkBtn(), settingsUnlinkBtn(), settingsUnlinkBtn2()].forEach(btn => {
        if (btn) btn.addEventListener('click', performUnlink);
    });

    // Incoming call
    const accBtn = acceptIncomingBtn();
    if (accBtn) accBtn.addEventListener('click', acceptIncomingCall);
    const rejBtn = rejectIncomingBtn();
    if (rejBtn) rejBtn.addEventListener('click', rejectIncomingCall);

    // New Chat — all trigger points
    ['new-chat-btn', 'list-empty-new-chat-btn', 'chat-empty-new-chat-btn'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.addEventListener('click', openNewChatModal);
    });

    // New Chat modal controls
    const ncClose  = document.getElementById('nc-close-btn');
    const ncCancel = document.getElementById('nc-cancel-btn');
    if (ncClose)  ncClose.addEventListener('click',  closeNewChatModal);
    if (ncCancel) ncCancel.addEventListener('click', closeNewChatModal);

    const ncConnect = document.getElementById('nc-connect-btn');
    if (ncConnect) ncConnect.addEventListener('click', connectNewChat);

    // Keyboard: Escape closes, Enter submits
    document.addEventListener('keydown', e => {
        const modal = document.getElementById('new-chat-modal');
        if (!modal || modal.classList.contains('hidden')) return;
        if (e.key === 'Escape') { closeNewChatModal(); return; }
        if (e.key === 'Enter') { e.preventDefault(); connectNewChat(); }
    });

    // Auto-format Peer ID as user types
    const ncPeerInput = document.getElementById('nc-peer-id-input');
    if (ncPeerInput) {
        ncPeerInput.addEventListener('input', () => {
            let raw = ncPeerInput.value.replace(/[^0-9]/g, '');
            if (raw.length > 9) raw = raw.slice(0, 9);
            let formatted = raw;
            if (raw.length > 6) formatted = `${raw.slice(0,3)}-${raw.slice(3,6)}-${raw.slice(6)}`;
            else if (raw.length > 3) formatted = `${raw.slice(0,3)}-${raw.slice(3)}`;
            ncPeerInput.value = formatted;
            // Reset error state on change
            ncPeerInput.classList.remove('nc-error');
            const hint = document.getElementById('nc-peer-id-hint');
            if (hint) { hint.textContent = '9-digit address in XXX-XXX-XXX format'; hint.classList.remove('nc-hint-error'); }
            setNcOfflineBox(false);
            setNcStatus(null);
        });
    }
}

// ═══════════════════════════════════════════════════════════════════════
// CONTACT LIST
// ═══════════════════════════════════════════════════════════════════════
function renderContactList(filter = '') {
    const list = contactList();
    if (!list) return;

    const filtered = contacts.filter(c => {
        const name = (c.label || c.id || '').toLowerCase();
        return name.includes(filter.toLowerCase());
    });

    list.innerHTML = '';

    if (filtered.length === 0) {
        const es = listEmptyState();
        if (es) {
            const clone = es.cloneNode(true);
            clone.classList.remove('hidden');
            list.appendChild(clone);
        }
        return;
    }

    filtered.forEach(c => {
        const isOnline = presenceMap[c.id] === 'online';
        const convData = conversations[c.id] || { messages: [], unread: 0 };
        const lastMsg  = convData.messages[convData.messages.length - 1];
        const preview  = lastMsg ? (lastMsg.content || lastMsg.type || '') : 'Tap to start a secure session';
        const initials = getInitials(c.label || c.id);

        const item = document.createElement('div');
        item.className = `contact-item${activePeer === c.id ? ' active' : ''}`;
        item.dataset.peerId = c.id;
        item.innerHTML = `
            <div class="contact-avatar">
                ${initials}
                ${isOnline ? '<div class="online-dot"></div>' : ''}
            </div>
            <div class="contact-body">
                <div class="contact-name">${escHtml(c.label || c.id)}</div>
                <div class="contact-preview">${escHtml(preview)}</div>
            </div>
            <div class="contact-meta">
                <div class="contact-time">${lastMsg?.timestamp || ''}</div>
                ${convData.unread > 0 ? `<div class="unread-badge">${convData.unread}</div>` : ''}
            </div>
        `;
        item.addEventListener('click', () => openConversation(c.id));
        list.appendChild(item);
    });

    updateGlobalUnreadBadge();
}

function filterContacts(q) {
    renderContactList(q);
}

function refreshContactPresence(peerId, online) {
    const item = document.querySelector(`.contact-item[data-peer-id="${peerId}"]`);
    if (!item) return;
    const av = item.querySelector('.contact-avatar');
    if (!av) return;
    const existing = av.querySelector('.online-dot');
    if (online && !existing) {
        const dot = document.createElement('div');
        dot.className = 'online-dot';
        av.appendChild(dot);
    } else if (!online && existing) {
        existing.remove();
    }
}

function updateGlobalUnreadBadge() {
    const total = Object.values(conversations).reduce((s, c) => s + (c.unread || 0), 0);
    const badge = chatsBadge();
    if (!badge) return;
    if (total > 0) {
        badge.textContent = total;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

// ═══════════════════════════════════════════════════════════════════════
// OPEN CONVERSATION
// ═══════════════════════════════════════════════════════════════════════
function openConversation(peerId) {
    // If switching to a different peer, reset session tracking for the new one
    if (activePeer !== peerId) {
        _sessionStarted = false;
        _pendingMsg = null;
        removeComposerChip();
    }

    activePeer = peerId;
    const contact = contacts.find(c => c.id === peerId);
    const name = contact?.label || peerId;
    const initials = getInitials(name);

    // Show chat view
    chatEmptyState().classList.add('hidden');
    chatView().classList.remove('hidden');

    // Header
    if (chatAvatar()) chatAvatar().textContent = initials;
    if (chatPeerName()) chatPeerName().textContent = name;
    updateChatHeaderPresence(peerId);

    // Render messages
    renderMessages(peerId);

    // Mark read
    if (conversations[peerId]) {
        conversations[peerId].unread = 0;
        updateGlobalUnreadBadge();
    }

    // Re-render contact list to remove unread badge
    const si = chatSearchInput();
    renderContactList(si?.value || '');

    // Highlight active contact
    document.querySelectorAll('.contact-item').forEach(el => {
        el.classList.toggle('active', el.dataset.peerId === peerId);
    });

    // Always show the composer immediately — session initiates lazily on first Send
    if (activeRoomId && client && client.e2eReady) {
        setComposerState('ready');
    } else {
        // Show input, but locked with a clear "session not yet started" placeholder
        setComposerState('pending');
    }
}

function updateChatHeaderPresence(peerId) {
    const isOnline = presenceMap[peerId] === 'online';
    const dot = chatStatusDot();
    const text = chatStatusText();
    if (dot) {
        dot.classList.toggle('online', isOnline);
        dot.style.background = isOnline ? 'var(--accent)' : 'var(--text-faint)';
    }
    if (text) text.textContent = isOnline ? 'Online' : 'Offline';
}

// ═══════════════════════════════════════════════════════════════════════
// MESSAGE RENDERING
// ═══════════════════════════════════════════════════════════════════════
function renderMessages(peerId) {
    const body = messageBody();
    if (!body) return;
    // Clear all message rows (preserve banners and typing indicator)
    body.querySelectorAll('.msg-row, .system-msg').forEach(el => el.remove());

    const conv = conversations[peerId];
    if (!conv) return;

    conv.messages.forEach(msg => {
        insertMessageNode(msg);
    });

    body.scrollTop = body.scrollHeight;
}

function appendMessage(fromPeerId, msg) {
    const isOutgoing = fromPeerId === profile.peerId;
    msg.direction = isOutgoing ? 'outgoing' : 'incoming';

    if (!conversations[fromPeerId] && !isOutgoing) {
        conversations[fromPeerId] = { messages: [], unread: 0 };
    }

    const targetId = isOutgoing ? activePeer : fromPeerId;
    if (!targetId) return;

    if (!conversations[targetId]) conversations[targetId] = { messages: [], unread: 0 };
    conversations[targetId].messages.push(msg);

    if (fromPeerId !== profile.peerId && activePeer !== fromPeerId) {
        conversations[targetId].unread++;
        updateGlobalUnreadBadge();
    }

    if (activePeer === targetId || activePeer === fromPeerId) {
        insertMessageNode(msg);
        const body = messageBody();
        if (body) body.scrollTop = body.scrollHeight;
    }

    renderContactList(chatSearchInput()?.value || '');
}

function insertMessageNode(msg) {
    const body = messageBody();
    if (!body) return;

    const row = document.createElement('div');
    row.className = `msg-row ${msg.direction}${msg.queued ? ' msg-queued' : ''}`;

    const content = msg.content || msg.text || (msg.type === 'audio' ? '🎙 Voice message' : msg.type === 'image' ? '🖼 Image' : '');

    row.innerHTML = `
        <div class="msg-bubble">${escHtml(String(content))}</div>
        <div class="msg-time">${msg.timestamp || ''}</div>
    `;

    // Insert before typing indicator
    const ti = body.querySelector('.typing-indicator');
    if (ti) body.insertBefore(row, ti);
    else body.appendChild(row);
}

function appendSystemMessage(text) {
    const body = messageBody();
    if (!body) return;
    const el = document.createElement('div');
    el.className = 'system-msg';
    el.style.cssText = 'text-align:center;font-size:0.75rem;color:var(--text-faint);padding:8px;';
    el.textContent = text;
    body.appendChild(el);
    body.scrollTop = body.scrollHeight;
}

function showSessionBanner() {
    const banner = sessionStartBanner();
    if (banner) banner.style.display = 'flex';
}

// ═══════════════════════════════════════════════════════════════════════
// COMPOSER STATE
// ═══════════════════════════════════════════════════════════════════════
function setComposerState(state) {
    // The composer-row is ALWAYS visible. We only control the send button
    // and the optional status chip shown above the input.
    const waiting = composerWaiting();
    const row     = composerRow();
    const sb      = sendBtn();
    const mi      = messageInput();
    const ct      = composerStatusText();

    // Always show the row, never hide the input from the user
    if (waiting) waiting.classList.add('hidden');
    if (row)     row.classList.remove('hidden');

    if (state === 'connecting') {
        // Session handshake in progress — show inline chip, lock send
        if (sb) sb.disabled = true;
        if (mi) {
            mi.disabled = false;
            mi.placeholder = 'Session connecting — type your first message…';
        }
        // Show a compact status chip inside the composer wrapper
        showComposerChip('connecting', 'Connecting to peer…');
    } else if (state === 'ready') {
        // E2E established — enable everything, remove chip
        if (sb) sb.disabled = false;
        if (mi) { mi.disabled = false; mi.placeholder = 'Type a secure message…'; mi.focus(); }
        removeComposerChip();
    } else if (state === 'pending') {
        // Waiting for first Send to trigger handshake
        if (sb) sb.disabled = false;   // ← send is active; session starts on first message
        if (mi) { mi.disabled = false; mi.placeholder = 'Type a message and press Send to connect…'; }
        removeComposerChip();
    } else {
        // idle — no peer selected
        if (sb) sb.disabled = true;
        if (mi) { mi.disabled = true; mi.placeholder = 'Select a contact to start…'; }
        removeComposerChip();
    }
}

// ── Composer status chip (tiny banner above input row) ──────────────────
function showComposerChip(type, text) {
    removeComposerChip();
    const composer = document.getElementById('composer');
    if (!composer) return;
    const chip = document.createElement('div');
    chip.id = 'composer-chip';
    chip.className = 'composer-chip';
    chip.innerHTML = `<span class="cc-dot ${type}"></span><span>${text}</span>`;
    composer.insertBefore(chip, composer.firstChild);
}

function removeComposerChip() {
    const chip = document.getElementById('composer-chip');
    if (chip) chip.remove();
}

// ═══════════════════════════════════════════════════════════════════════
// SEND MESSAGE  (lazy session initiation)
// ═══════════════════════════════════════════════════════════════════════
let _typingTimer   = null;
let _pendingMsg    = null;   // message queued while session establishes
let _sessionStarted = false; // prevents double INITIATE_CHAT

function sendMessage() {
    const mi = messageInput();
    const text = mi?.value?.trim();
    if (!text || !client) return;

    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const msg = { type: 'text', content: text, direction: 'outgoing', timestamp: ts };

    if (activeRoomId && client.e2eReady) {
        // ── Session already live — send immediately ──────────────────────
        client.sendTextMessage(JSON.stringify({ type: 'text', content: text }));
        appendMessage(profile.peerId, { ...msg });
        mi.value = '';
        mi.focus();
        _lastSyncDate = Date.now();
    } else {
        // ── Session not yet established — queue message and initiate ─────
        // Show the message optimistically in the chat (greyed state)
        const queuedMsg = { ...msg, queued: true };
        appendMessage(profile.peerId, { ...queuedMsg });
        mi.value = '';
        mi.focus();

        // Store as pending so we send it the moment E2E is ready
        _pendingMsg = { type: 'text', content: text };

        if (!_sessionStarted && activePeer) {
            _sessionStarted = true;
            setComposerState('connecting');
            showComposerChip('connecting', 'Connecting to peer — message will send automatically…');
            client.sendChatRequest(activePeer);
        }
    }
}

function handleTyping() {
    if (!client || !activeRoomId) return;
    client.sendPayload({ type: 'TYPING_STATUS', roomId: activeRoomId, isTyping: true });
    clearTimeout(_typingTimer);
    _typingTimer = setTimeout(() => {
        if (client && activeRoomId) {
            client.sendPayload({ type: 'TYPING_STATUS', roomId: activeRoomId, isTyping: false });
        }
    }, 2000);
}

// ═══════════════════════════════════════════════════════════════════════
// TYPING INDICATOR
// ═══════════════════════════════════════════════════════════════════════
function handleTypingStatus(data) {
    const ti = typingIndicator();
    if (!ti) return;
    if (data.isTyping) {
        ti.classList.remove('hidden');
        const body = messageBody();
        if (body) body.scrollTop = body.scrollHeight;
    } else {
        ti.classList.add('hidden');
    }
}

// ═══════════════════════════════════════════════════════════════════════
// PROFILE RENDERING
// ═══════════════════════════════════════════════════════════════════════
function renderProfile() {
    const name = profile.displayName || profile.peerId || '—';
    if (profileDisplayName()) profileDisplayName().textContent = name;
    if (profilePeerId())      profilePeerId().textContent      = profile.peerId || '—';
    if (profileBio())         profileBio().textContent          = profile.bio || '';
    if (profileAvatarLg())    profileAvatarLg().textContent     = getInitials(name);
}

// ═══════════════════════════════════════════════════════════════════════
// VOICE & VIDEO CALLS
// ═══════════════════════════════════════════════════════════════════════
async function initiateCall(type) {
    if (!activePeer || !activeRoomId || !client) return;
    activeCallType = type;
    activeCallPeerId = activePeer;
    const name = contacts.find(c => c.id === activePeer)?.label || activePeer;

    try {
        const constraints = type === 'video'
            ? { audio: true, video: true }
            : { audio: true, video: false };

        localStream = await navigator.mediaDevices.getUserMedia(constraints);

        peerConnection = buildPeerConnection();

        localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

        if (type === 'video') {
            const lv = localVideo();
            if (lv) lv.srcObject = localStream;
        }

        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);

        client.sendPayload({
            type: 'CALL_OFFER',
            roomId: activeRoomId,
            callType: type,
            payload: { sdp: offer.sdp, type: offer.type },
        });

        openCallUI(type, name, 'Calling…');

    } catch (err) {
        console.error('[Call] Error initiating call:', err);
        alert('Could not access microphone/camera. Please check permissions.');
    }
}

function handleIncomingCall(data) {
    const name = contacts.find(c => c.id === data.senderId)?.label || data.senderId;
    activeCallPeerId = data.senderId;
    activeCallType   = data.callType || 'voice';

    // Store offer for accepting
    window._pendingCallOffer = data;

    // Show banner
    showIncomingBanner(name, data.callType || 'voice');
    playRingtone();
}

function showIncomingBanner(name, type) {
    const banner = incomingCallBanner();
    if (!banner) return;
    if (icCallerName()) icCallerName().textContent = name;
    if (icAvatar())     icAvatar().textContent     = getInitials(name);
    if (icCallType())   icCallType().textContent   = `Incoming encrypted ${type} call…`;
    banner.classList.remove('hidden');
}

async function acceptIncomingCall() {
    stopRingtone();
    incomingCallBanner().classList.add('hidden');
    const offer = window._pendingCallOffer;
    if (!offer) return;

    const name = contacts.find(c => c.id === activeCallPeerId)?.label || activeCallPeerId;

    try {
        const constraints = activeCallType === 'video'
            ? { audio: true, video: true }
            : { audio: true, video: false };

        localStream = await navigator.mediaDevices.getUserMedia(constraints);
        peerConnection = buildPeerConnection();
        localStream.getTracks().forEach(t => peerConnection.addTrack(t, localStream));

        if (activeCallType === 'video') {
            const lv = localVideo();
            if (lv) lv.srcObject = localStream;
        }

        await peerConnection.setRemoteDescription({ type: offer.payload.type, sdp: offer.payload.sdp });
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        client.sendPayload({
            type: 'CALL_ANSWER',
            roomId: activeRoomId,
            payload: { sdp: answer.sdp, type: answer.type },
        });

        openCallUI(activeCallType, name, 'Connecting…');

    } catch (err) {
        console.error('[Call] Error accepting:', err);
    }
}

function rejectIncomingCall() {
    stopRingtone();
    incomingCallBanner().classList.add('hidden');
    window._pendingCallOffer = null;
    if (client && activeRoomId) {
        client.sendPayload({ type: 'END_CALL', roomId: activeRoomId });
    }
}

async function handleCallAnswer(data) {
    if (!peerConnection) return;
    try {
        await peerConnection.setRemoteDescription({ type: data.payload.type, sdp: data.payload.sdp });
        // Timer starts on ICE connected event — see buildPeerConnection
    } catch (err) {
        console.error('[Call] Error setting answer:', err);
    }
}

async function handleIceCandidate(data) {
    if (!peerConnection || !data.candidate) return;
    try {
        await peerConnection.addIceCandidate(data.candidate);
    } catch (err) {
        console.error('[ICE]', err);
    }
}

function buildPeerConnection() {
    const config = {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
        ]
    };
    const pc = new RTCPeerConnection(config);

    pc.onicecandidate = e => {
        if (e.candidate && client && activeRoomId) {
            client.sendPayload({ type: 'ICE_CANDIDATE', roomId: activeRoomId, candidate: e.candidate });
        }
    };

    pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
            startCallTimer();
            const st = coStatusText();
            if (st) st.textContent = 'Encrypted call active';
        } else if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
            terminateCall();
        }
    };

    pc.ontrack = e => {
        if (!remoteStream) remoteStream = new MediaStream();
        e.streams[0]?.getTracks().forEach(t => remoteStream.addTrack(t));
        const rv = remoteVideo();
        if (rv) rv.srcObject = remoteStream || e.streams[0];
    };

    return pc;
}

function openCallUI(type, name, statusMsg) {
    const initials = getInitials(name);
    if (type === 'video') {
        const vo = videoOverlay();
        if (vo) vo.classList.remove('hidden');
        if (videoPeerName()) videoPeerName().textContent = name;
    } else {
        const co = callOverlay();
        if (co) co.classList.remove('hidden');
        if (coAvatar())     coAvatar().textContent     = initials;
        if (coPeerName())   coPeerName().textContent   = name;
        if (coStatusText()) coStatusText().textContent = statusMsg;
    }
}

function terminateCall() {
    stopCallTimer();
    stopRingtone();

    // Notify peer
    if (client && activeRoomId) {
        try { client.sendPayload({ type: 'END_CALL', roomId: activeRoomId }); } catch (_) {}
    }

    // Stop streams
    localStream?.getTracks().forEach(t => t.stop());
    remoteStream?.getTracks().forEach(t => t.stop());
    localStream = null; remoteStream = null;

    if (peerConnection) { try { peerConnection.close(); } catch (_) {} peerConnection = null; }

    // Hide overlays
    callOverlay()?.classList.add('hidden');
    videoOverlay()?.classList.add('hidden');
    incomingCallBanner()?.classList.add('hidden');
}

function startCallTimer() {
    callStartTime = Date.now();
    callTimerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
        const m = Math.floor(elapsed / 60);
        const s = String(elapsed % 60).padStart(2, '0');
        const str = `${m}:${s}`;
        if (callTimer())   callTimer().textContent   = str;
        if (videoTimerEl()) videoTimerEl().textContent = str;
    }, 1000);
}

function stopCallTimer() {
    clearInterval(callTimerInterval);
    callTimerInterval = null;
    if (callTimer())   callTimer().textContent   = '0:00';
    if (videoTimerEl()) videoTimerEl().textContent = '0:00';
}

function playRingtone() {
    // Use Web Audio API to generate a simple ring tone
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const playBeep = () => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain); gain.connect(ctx.destination);
            osc.frequency.value = 880;
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
            osc.start(ctx.currentTime);
            osc.stop(ctx.currentTime + 0.4);
        };
        playBeep();
        ringtoneInterval = setInterval(playBeep, 2000);
    } catch (_) {}
}

function stopRingtone() {
    clearInterval(ringtoneInterval);
    ringtoneInterval = null;
}

// ═══════════════════════════════════════════════════════════════════════
// CALL CONTROLS WIRING
// ═══════════════════════════════════════════════════════════════════════
function wireCallControls() {
    // Voice overlay
    const coBtnMute = coMuteBtn();
    if (coBtnMute) coBtnMute.addEventListener('click', () => {
        if (!localStream) return;
        const track = localStream.getAudioTracks()[0];
        if (track) { track.enabled = !track.enabled; coBtnMute.classList.toggle('active', !track.enabled); }
    });

    const coBtnEnd = coEndBtn();
    if (coBtnEnd) coBtnEnd.addEventListener('click', terminateCall);

    // Video overlay
    const vcBtnMute = vcMuteBtn();
    if (vcBtnMute) vcBtnMute.addEventListener('click', () => {
        if (!localStream) return;
        const track = localStream.getAudioTracks()[0];
        if (track) { track.enabled = !track.enabled; vcBtnMute.classList.toggle('active', !track.enabled); }
    });

    const vcBtnCam = vcCamBtn();
    if (vcBtnCam) vcBtnCam.addEventListener('click', () => {
        if (!localStream) return;
        const track = localStream.getVideoTracks()[0];
        if (track) { track.enabled = !track.enabled; vcBtnCam.classList.toggle('active', !track.enabled); }
    });

    const vcBtnEnd = vcEndBtn();
    if (vcBtnEnd) vcBtnEnd.addEventListener('click', terminateCall);

    const vcBtnFs = vcFullscreenBtn();
    if (vcBtnFs) vcBtnFs.addEventListener('click', () => {
        const vo = videoOverlay();
        if (!vo) return;
        if (!document.fullscreenElement) { vo.requestFullscreen?.(); }
        else { document.exitFullscreen?.(); }
    });

    // Make PiP draggable
    makeDraggable(document.getElementById('local-video-pip'));
}

function makeDraggable(el) {
    if (!el) return;
    let dx = 0, dy = 0, x = 0, y = 0;
    el.addEventListener('mousedown', e => {
        e.preventDefault();
        x = e.clientX; y = e.clientY;
        document.addEventListener('mousemove', drag);
        document.addEventListener('mouseup', stopDrag);
    });
    function drag(e) {
        dx = x - e.clientX; dy = y - e.clientY;
        x = e.clientX; y = e.clientY;
        el.style.top  = `${el.offsetTop  - dy}px`;
        el.style.left = `${el.offsetLeft - dx}px`;
        el.style.right = 'auto'; el.style.bottom = 'auto';
    }
    function stopDrag() {
        document.removeEventListener('mousemove', drag);
        document.removeEventListener('mouseup', stopDrag);
    }
}

// ═══════════════════════════════════════════════════════════════════════
// REVOKE / UNLINK
// ═══════════════════════════════════════════════════════════════════════
function handleRevoke() {
    localStorage.removeItem('wipetext_web_real_peer_id');
    myRealPeerId = null;
    // Show landing page again
    companionApp()?.classList.add('hidden');
    landingPage()?.classList.remove('hidden');
    window.location.reload();
}

function performUnlink() {
    if (!confirm('Unlink this browser session? You will need to scan the QR code again to reconnect.')) return;
    if (client) {
        try {
            client.sendPayload({ type: 'REVOKE_WEB_LINK', sessionId: `${profile.peerId}/web` });
        } catch (_) {}
    }
    handleRevoke();
}

// ═══════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════
function getInitials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/[\s\-]+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
}

function escHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ═══════════════════════════════════════════════════════════════════════
// NEW CHAT MODAL
// ═══════════════════════════════════════════════════════════════════════

function openNewChatModal() {
    const modal = document.getElementById('new-chat-modal');
    if (!modal) return;
    modal.classList.remove('hidden');

    // Reset state
    const peerInput = document.getElementById('nc-peer-id-input');
    const nameInput = document.getElementById('nc-name-input');
    if (peerInput) { peerInput.value = ''; peerInput.classList.remove('nc-error'); }
    if (nameInput) nameInput.value = '';
    setNcStatus(null);
    setNcOfflineBox(false);
    resetNcHint();

    // Focus peer ID field after animation
    setTimeout(() => { if (peerInput) peerInput.focus(); }, 100);

    // Re-initialize lucide icons inside modal
    lucide.createIcons();
}

function closeNewChatModal() {
    const modal = document.getElementById('new-chat-modal');
    if (modal) modal.classList.add('hidden');
    setNcStatus(null);
    setNcOfflineBox(false);
}

async function connectNewChat() {
    const peerInput = document.getElementById('nc-peer-id-input');
    const nameInput = document.getElementById('nc-name-input');
    if (!peerInput) return;

    const rawId   = peerInput.value.trim();
    const label   = nameInput?.value.trim() || null;

    // Validate format
    if (!validatePeerId(rawId)) {
        peerInput.classList.add('nc-error');
        const hint = document.getElementById('nc-peer-id-hint');
        if (hint) {
            hint.textContent = 'Please enter a valid 9-digit Peer ID (XXX-XXX-XXX)';
            hint.classList.add('nc-hint-error');
        }
        peerInput.focus();
        return;
    }

    // Self-check
    if (rawId === profile.peerId) {
        peerInput.classList.add('nc-error');
        const hint = document.getElementById('nc-peer-id-hint');
        if (hint) {
            hint.textContent = 'You cannot start a conversation with yourself.';
            hint.classList.add('nc-hint-error');
        }
        return;
    }

    // Disable Connect button during check
    const connectBtn = document.getElementById('nc-connect-btn');
    if (connectBtn) connectBtn.disabled = true;

    // Show checking status
    setNcStatus('checking');
    setNcOfflineBox(false);

    // Use existing CHECK_PRESENCE WebSocket flow
    let isOnline = false;
    try {
        isOnline = await checkPeerPresence(rawId);
    } catch (_) {
        isOnline = false;
    }

    if (connectBtn) connectBtn.disabled = false;

    if (!isOnline) {
        // Show offline warning — user can still proceed or cancel
        setNcStatus(null);
        setNcOfflineBox(true);

        // Give them a way to still proceed (send request anyway)
        if (connectBtn) {
            connectBtn.textContent = '';
            connectBtn.innerHTML = '<i data-lucide="send" style="width:15px;height:15px;"></i> Send Request Anyway';
            lucide.createIcons();
            // Next click skips presence and creates conversation immediately
            connectBtn.onclick = () => finaliseNewChat(rawId, label, false);
        }
        return;
    }

    // Online — proceed immediately
    finaliseNewChat(rawId, label, true);
}

/**
 * Returns a Promise<boolean> that resolves to whether the peer is online.
 * Uses the existing CHECK_PRESENCE → PRESENCE_STATUS WebSocket round-trip.
 */
function checkPeerPresence(peerId) {
    return new Promise((resolve) => {
        if (!client) { resolve(false); return; }

        const timeout = setTimeout(() => resolve(false), 5000);

        const origPresenceResult = client.onPresenceResult;
        client.onPresenceResult = (online) => {
            clearTimeout(timeout);
            client.onPresenceResult = origPresenceResult;
            resolve(online);
        };

        client.checkPresence(peerId);
    });
}

function finaliseNewChat(peerId, label, isOnline) {
    // Close modal
    closeNewChatModal();

    // Add to contacts list if not already there
    if (!contacts.find(c => c.id === peerId)) {
        contacts.push({ id: peerId, label: label || null });
    } else if (label) {
        const existing = contacts.find(c => c.id === peerId);
        if (!existing.label) existing.label = label;
    }

    // Seed conversation
    if (!conversations[peerId]) conversations[peerId] = { messages: [], unread: 0 };

    // Update presence map optimistically
    presenceMap[peerId] = isOnline ? 'online' : 'offline';

    // Re-render contact list
    renderContactList(chatSearchInput()?.value || '');

    // Open the conversation immediately
    openConversation(peerId);

    // Reset the Connect button label for next use
    const connectBtn = document.getElementById('nc-connect-btn');
    if (connectBtn) {
        connectBtn.disabled = false;
        connectBtn.innerHTML = '<i data-lucide="zap" style="width:15px;height:15px;"></i> Connect';
        connectBtn.onclick = null; // restore to delegated handler
        lucide.createIcons();
    }
}

// ── UI helpers ──────────────────────────────────────────────────────────

/**
 * Show/hide and configure the status row inside the modal.
 * state: null = hide | 'checking' = spinner + text
 */
function setNcStatus(state) {
    const box  = document.getElementById('nc-status');
    const text = document.getElementById('nc-status-text');
    const icon = document.getElementById('nc-status-icon');
    if (!box) return;
    if (!state) {
        box.classList.add('hidden');
        return;
    }
    box.classList.remove('hidden');
    if (state === 'checking') {
        if (text) text.textContent = 'Checking if peer is online…';
        if (icon) { icon.setAttribute('data-lucide', 'loader-2'); icon.style.animation = 'spin-ldr 0.9s linear infinite'; }
    }
    lucide.createIcons();
}

function setNcOfflineBox(show) {
    const box = document.getElementById('nc-offline-box');
    if (!box) return;
    if (show) box.classList.remove('hidden');
    else      box.classList.add('hidden');
}

function resetNcHint() {
    const hint = document.getElementById('nc-peer-id-hint');
    if (hint) { hint.textContent = '9-digit address in XXX-XXX-XXX format'; hint.classList.remove('nc-hint-error'); }
}

/**
 * Validates a formatted Peer ID: exactly XXX-XXX-XXX (9 digits, 2 dashes).
 */
function validatePeerId(id) {
    return /^\d{3}-\d{3}-\d{3}$/.test(id);
}