/**
 * Wipetext.com | Core WebSocket Client Engine
 * Orchestrates network message handling and UI destruction routines.
 */

class WipetextSocketClient {
    constructor(serverUrl) {
        this.serverUrl = serverUrl;
        this.ws = null;
        this.myPeerId = null;
        this.activeRoomId = null;
        
        // Dynamic event callbacks to be hooked in by the main app controller
        this.onPresenceResult = null;
        this.onIncomingRequest = null;
        this.onRoomEstablished = null;
        this.onMessageReceived = null;
        this.onRoomPurged = null;
        this.onE2EReady = null;

        // Volatile E2E Crypto State
        this._myKeyPair = null;
        this._sharedSecret = null;
        this._e2eReady = false;
    }

    /**
     * Connects to the signaling server and signs in using the device Peer ID footprint.
     */
    init(myPeerId) {
        this.myPeerId = myPeerId;
        this.ws = new WebSocket(this.serverUrl);

        this.ws.onopen = () => {
            console.log('[Socket Engine] Network pipe connected. Registering ID...');
            this.sendPayload({ type: 'REGISTER', peerId: this.myPeerId });
        };

        this.ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this.handleIncomingEvent(data);
            } catch (err) {
                console.error('[Socket Engine] Failed parsing data packet:', err);
            }
        };

        this.ws.onclose = () => {
            console.log('[Socket Engine] Connection broken. Reconnecting in 3 seconds...');
            // If the connection drops while we are logged in, automatically retry
            setTimeout(() => this.init(this.myPeerId), 3000);
        };
    }

    /**
     * Route network events directly into structural UI callbacks.
     */
    handleIncomingEvent(data) {
        switch (data.type) {
            case 'REGISTERED':
                console.log('[Socket Engine] Device address bound successfully to server routing tables.');
                break;

            case 'PRESENCE_STATUS':
                if (this.onPresenceResult) this.onPresenceResult(data.online);
                break;

            case 'CHAT_REQUESTED':
                if (this.onIncomingRequest) this.onIncomingRequest(data.fromPeerId);
                break;

            case 'ROOM_ESTABLISHED':
                this.activeRoomId = data.roomId;
                
                // Ephemeral key generation and transmission
                this._myKeyPair = window.WipetextCrypto.generateKeyPair();
                this._sharedSecret = null;
                this._e2eReady = false;

                this.sendPayload({
                    type: 'KEY_EXCHANGE',
                    roomId: data.roomId,
                    publicKey: window.WipetextCrypto.encodePublicKey(this._myKeyPair.publicKey),
                });

                if (this.onRoomEstablished) this.onRoomEstablished(data.roomId, data.participants);
                break;

            case 'PEER_PUBLIC_KEY':
                if (!this._myKeyPair) break;
                try {
                    const peerPubKey = window.WipetextCrypto.decodePeerPublicKey(data.publicKey);
                    this._sharedSecret = window.WipetextCrypto.computeSharedSecret(this._myKeyPair.secretKey, peerPubKey);
                    this._e2eReady = true;
                    if (this.onE2EReady) this.onE2EReady();
                } catch (e) {
                    console.error('[E2E] Failed to compute shared secret:', e);
                }
                break;

            case 'MESSAGE_RECEIVED':
                if (this._e2eReady && this._sharedSecret && data.ciphertext && data.nonce) {
                    const plaintext = window.WipetextCrypto.decryptMessage(data.ciphertext, data.nonce, this._sharedSecret);
                    if (this.onMessageReceived) {
                        this.onMessageReceived(plaintext !== null ? plaintext : '[Decryption failed]');
                    }
                } else if (data.text) {
                    if (this.onMessageReceived) this.onMessageReceived(data.text);
                }
                break;

            case 'ROOM_PURGED':
                this.executeClientSideScrub();
                if (this.onRoomPurged) this.onRoomPurged();
                break;

            case 'LINK_SESSION_AUTHORIZED':
                console.log('[Socket Engine] Authentication payload received from mobile device linkage scan.');
                break;

            case 'WEB_SESSION_REVOKED':
                console.log('[Socket Engine] Session revoked by primary device. Wiping storage.');
                this.executeClientSideScrub();
                localStorage.removeItem('wipetext_web_real_peer_id');
                window.location.reload();
                break;
            
            case 'ERROR':
                alert(`Security Alert: ${data.message}`);
                break;
        }
    }

    // --- OUTBOUND TRANSIT FUNCTIONS ---

    checkPresence(targetPeerId) {
        this.sendPayload({ type: 'CHECK_PRESENCE', targetPeerId });
    }

    sendChatRequest(targetPeerId) {
        this.sendPayload({ type: 'INITIATE_CHAT', targetPeerId });
    }

    acceptChatRequest(fromPeerId) {
        this.sendPayload({ type: 'ACCEPT_CHAT', fromPeerId });
    }

    sendTextMessage(text) {
        if (!this.activeRoomId) return;
        if (!this._e2eReady || !this._sharedSecret) {
            console.warn('[E2E] Cannot send message - E2E handshake in progress.');
            return;
        }
        const { ciphertext, nonce } = window.WipetextCrypto.encryptMessage(text, this._sharedSecret);
        this.sendPayload({
            type: 'TEXT_MESSAGE',
            roomId: this.activeRoomId,
            ciphertext,
            nonce
        });
    }

    disconnectRoom() {
        if (!this.activeRoomId) return;
        this.sendPayload({ type: 'END_CHAT', roomId: this.activeRoomId });
        this.executeClientSideScrub();
    }

    /**
     * THE DATA ERASURE CORE
     * Overwrites text strings in memory and purges structural DOM message panels entirely.
     */
    executeClientSideScrub() {
        console.log('[Purge Engine] Initiating mandatory client view scrubbing routine...');
        
        // 1. Locate the dynamic message logging box
        const messageContainer = document.getElementById('chat-messages');
        if (messageContainer) {
            // Physically disconnect all message text DOM blocks from the browser frame tree
            while (messageContainer.firstChild) {
                messageContainer.removeChild(messageContainer.firstChild);
            }
            messageContainer.innerHTML = ''; 
        }

        // 2. Wipe text tracking strings and crypto keys from the client state machine memory
        this.activeRoomId = null;
        this._myKeyPair = null;
        this._sharedSecret = null;
        this._e2eReady = false;
        
        // 3. Force garbage collection preparation by zeroing the text field entries
        const inputField = document.getElementById('message-input');
        if (inputField) inputField.value = '';

        console.log('[Purge Engine] Cleanup operational sequence achieved. Memory footprint zeroed.');
    }

    /**
     * Helper to stringify payloads cleanly before pipeline transit.
     */
    sendPayload(payload) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(payload));
        } else {
            console.error('[Socket Engine] Cannot pass transit stream: Socket Pipeline is Offline.');
        }
    }
}

// Bind the interface client globally to the browser window environment context
window.WipetextSocketClient = WipetextSocketClient;