/**
 * Wipetext.com | Client Anonymization & Identity Generation
 * Handles multi-device session key management and address formatting utilities.
 */

const WipetextCrypto = {
    // Linked session storage keys synchronized via your mobile phone scan
    LOCAL_STORAGE_KEY: 'wipetext_web_real_peer_id',

    /**
     * Retrieves the synchronized Peer ID passed from the phone app scanner link.
     * @returns {string|null} The formatted 9-digit identification address or null if unauthenticated.
     */
    getOrCreateIdentity() {
        // draw from the newly linked web peer storage location
        let peerId = localStorage.getItem(this.LOCAL_STORAGE_KEY);
        
        if (!peerId) {
            console.log(`[Crypto Engine] No linked session found. Web client is currently unauthenticated.`);
            return null;
        }
        
        console.log(`[Crypto Engine] Active authenticated session linked to address: ${peerId}`);
        return peerId;
    },

    /**
     * Generates a secure, mathematically unique 9-digit sequence formatted as XXX-XXX-XXX.
     * Kept intact for local web-only sandboxed fallbacks if needed.
     * @returns {string} Formatted numeric string.
     */
    generateRandom9DigitId() {
        // Use the browser's native cryptographically secure random number generator (Web Crypto API)
        const array = new Uint32Array(3);
        window.crypto.getRandomValues(array);

        // Map the random integers into individual 3-digit segments [100, 999]
        const segment1 = Math.floor((array[0] / 0xFFFFFFFF) * 900) + 100;
        const segment2 = Math.floor((array[1] / 0xFFFFFFFF) * 900) + 100;
        const segment3 = Math.floor((array[2] / 0xFFFFFFFF) * 900) + 100;

        return `${segment1}-${segment2}-${segment3}`;
    },

    /**
     * Explicit identity purge routine.
     * Erases the linked mobile identity entirely from browser storage.
     */
    purgeIdentity() {
        localStorage.removeItem(this.LOCAL_STORAGE_KEY);
        console.log('[Crypto Engine] Local identity footprint absolutely purged from device.');
    },

    generateKeyPair() {
        return window.nacl.box.keyPair();
    },

    encodePublicKey(publicKey) {
        return window.nacl.util.encodeBase64(publicKey);
    },

    decodePeerPublicKey(base64Key) {
        return window.nacl.util.decodeBase64(base64Key);
    },

    computeSharedSecret(mySecretKey, peerPublicKey) {
        return window.nacl.box.before(peerPublicKey, mySecretKey);
    },

    encryptMessage(plaintext, sharedSecret) {
        const messageBytes = window.nacl.util.decodeUTF8(plaintext);
        const nonce = window.nacl.randomBytes(window.nacl.box.nonceLength);
        const encrypted = window.nacl.box.after(messageBytes, nonce, sharedSecret);

        return {
            ciphertext: window.nacl.util.encodeBase64(encrypted),
            nonce: window.nacl.util.encodeBase64(nonce),
        };
    },

    decryptMessage(ciphertextB64, nonceB64, sharedSecret) {
        try {
            const ciphertext = window.nacl.util.decodeBase64(ciphertextB64);
            const nonce = window.nacl.util.decodeBase64(nonceB64);
            const decrypted = window.nacl.box.open.after(ciphertext, nonce, sharedSecret);

            if (!decrypted) {
                return null;
            }

            return window.nacl.util.encodeUTF8(decrypted);
        } catch (err) {
            console.error('[E2ECrypto] Decryption error:', err);
            return null;
        }
    }
};

// Bind the Crypto utility globally to the browser window object context
window.WipetextCrypto = WipetextCrypto;