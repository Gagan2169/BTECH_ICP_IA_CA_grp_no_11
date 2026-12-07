
/**
 * Decides which incoming WhatsApp messages the bot is allowed to act on.
 *
 * This file contains only pure filtering logic.
 * It does not directly interact with WhatsApp, databases, or APIs.
 *
 * All dependencies are injected so that the filtering rules
 * can be tested independently without requiring a phone or network.
 */

// Default time for which a message ID is remembered.
const DEFAULT_DUPLICATE_TTL_MS = 10 * 60 * 1000; // 10 minutes


/**
 * Converts a WhatsApp number into a standard numeric format.
 *
 * Example:
 * "919876543210@c.us"  → "919876543210"
 * "+91 98765 43210"    → "919876543210"
 */
const normalizeNumber = (value = '') => {

    const number = String(value);

    const withoutWhatsAppSuffix = number.split('@')[0];

    const normalizedNumber = withoutWhatsAppSuffix.replace(/\D/g, '');

    return normalizedNumber;
};


// Supported WhatsApp message types.
const TEXT_TYPES = new Set([
    'chat'
]);

const VOICE_TYPES = new Set([
    'ptt',
    'audio'
]);


/**
 * Identifies whether an incoming message is text or voice.
 *
 * Returns:
 * 'text'  → Text message
 * 'voice' → Voice message
 * null    → Unsupported message type
 */
const getMessageKind = (message) => {

    const type = message?.type;

    if (TEXT_TYPES.has(type)) {

        return 'text';

    }

    if (VOICE_TYPES.has(type)) {

        return 'voice';

    }

    return null;
};


/**
 * Extracts the unique ID of a WhatsApp message.
 */
const getMessageId = (message) => {

    const serializedId = message?.id?._serialized;

    if (serializedId) {

        return serializedId;

    }

    const simpleId = message?.id?.id;

    if (simpleId) {

        return simpleId;

    }

    return null;
};


// Different reasons for accepting or rejecting a message.
const REASONS = Object.freeze({

    ACCEPTED: 'ACCEPTED',

    EMPTY_MESSAGE: 'EMPTY_MESSAGE',

    FROM_SELF: 'FROM_SELF',

    GROUP_MESSAGE: 'GROUP_MESSAGE',

    STATUS_BROADCAST: 'STATUS_BROADCAST',

    OWNER_NOT_CONFIGURED: 'OWNER_NOT_CONFIGURED',

    UNAUTHORIZED_SENDER: 'UNAUTHORIZED_SENDER',

    SENDER_ID_UNRESOLVED: 'SENDER_ID_UNRESOLVED',

    MISSING_MESSAGE_ID: 'MISSING_MESSAGE_ID',

    DUPLICATE: 'DUPLICATE',

    UNSUPPORTED_TYPE: 'UNSUPPORTED_TYPE',

});


/**
 * Creates a message filter for incoming WhatsApp messages.
 *
 * @param {object} options
 * @param {string} options.ownerNumber
 *        WhatsApp number of the owner.
 *
 * @param {string[]} options.allowedNumbers
 *        Additional numbers that are allowed to send messages.
 *
 * @param {number} options.duplicateTtlMs
 *        Time for which duplicate message IDs are stored.
 */
const createMessageFilter = ({

    ownerNumber = '',

    allowedNumbers = [],

    duplicateTtlMs = DEFAULT_DUPLICATE_TTL_MS,

} = {}) => {


    // Normalize the owner's WhatsApp number.
    const normalizedOwnerNumber = normalizeNumber(ownerNumber);


    // Normalize all additional authorized numbers.
    const normalizedAllowedNumbers = allowedNumbers.map((number) => {

        return normalizeNumber(number);

    });


    // Combine the owner number and additional authorized numbers.
    const allAllowedNumbers = [

        normalizedOwnerNumber,

        ...normalizedAllowedNumbers,

    ];


    // Remove empty values and store authorized numbers in a Set.
    const allowedSenders = new Set(

        allAllowedNumbers.filter((number) => {

            return Boolean(number);

        })

    );


    // Stores message IDs that have already been processed.
    // Key   → Message ID
    // Value → Timestamp when the message was first received.
    const seenMessages = new Map();


    /**
     * Removes expired message IDs from the Map.
     *
     * This prevents old message IDs from remaining in memory forever.
     */
    const pruneSeen = () => {

        const currentTime = Date.now();

        const cutoffTime = currentTime - duplicateTtlMs;


        for (const [messageId, seenAt] of seenMessages) {

            if (seenAt < cutoffTime) {

                seenMessages.delete(messageId);

            }

        }

    };


    /**
     * Checks whether an incoming WhatsApp message
     * satisfies all the filtering rules.
     *
     * Returns an object containing:
     * accepted → Whether the message is allowed.
     * reason   → Why the message was accepted or rejected.
     */
    const evaluate = (message, { ownerSelfChat = false, verifiedSenderNumber } = {}) => {


        // Rule 1: Reject empty or missing messages.
        if (!message) {

            return {

                accepted: false,

                reason: REASONS.EMPTY_MESSAGE,

            };

        }


        // Rule 2: Ignore messages sent by our own WhatsApp account.
        if (message.fromMe && !ownerSelfChat) {

            return {

                accepted: false,

                reason: REASONS.FROM_SELF,

            };

        }


        // Get the sender's WhatsApp chat ID.
        const chatId = String(message.fromMe ? message.to || '' : message.from || '');


        // Rule 3: Ignore WhatsApp status broadcasts.
        if (
            chatId === 'status@broadcast' ||
            message.isStatus
        ) {

            return {

                accepted: false,

                reason: REASONS.STATUS_BROADCAST,

            };

        }


        // Rule 4: Ignore messages coming from WhatsApp groups.
        if (
            chatId.endsWith('@g.us') ||
            message.isGroup
        ) {

            return {

                accepted: false,

                reason: REASONS.GROUP_MESSAGE,

            };

        }


        // Rule 5: Check whether an owner number is configured.
        if (allowedSenders.size === 0) {

            return {

                accepted: false,

                reason: REASONS.OWNER_NOT_CONFIGURED,

            };

        }


        // Rule 6: Verify whether the sender is authorized.
        const normalizedSenderNumber = verifiedSenderNumber === undefined
            ? normalizeNumber(chatId)
            : normalizeNumber(verifiedSenderNumber);

        if (!normalizedSenderNumber) {
            return {

                accepted: false,

                reason: REASONS.SENDER_ID_UNRESOLVED,

            };
        }

        const isAuthorized = allowedSenders.has(
            normalizedSenderNumber
        );

        if (!isAuthorized) {

            return {

                accepted: false,

                reason: REASONS.UNAUTHORIZED_SENDER,

            };

        }


        // Rule 7: Identify the message type.
        const kind = getMessageKind(message);

        if (!kind) {

            return {

                accepted: false,

                reason: REASONS.UNSUPPORTED_TYPE,

            };

        }


        // Rule 8: Extract the unique message ID.
        const messageId = getMessageId(message);

        if (!messageId) {

            return {

                accepted: false,

                reason: REASONS.MISSING_MESSAGE_ID,

            };

        }


        // Remove expired message IDs before checking duplicates.
        pruneSeen();


        // Rule 9: Reject messages that have already been processed.
        if (seenMessages.has(messageId)) {

            return {

                accepted: false,

                reason: REASONS.DUPLICATE,

                messageId,

            };

        }


        // Store the message ID with its first received timestamp.
        seenMessages.set(

            messageId,

            Date.now()

        );


        // All filtering rules have passed.
        return {

            accepted: true,

            reason: REASONS.ACCEPTED,

            kind,

            messageId,

        };

    };


    /**
     * Clears all previously stored message IDs.
     *
     * Useful for unit testing and debugging.
     */
    const resetSeenMessages = () => {

        seenMessages.clear();

    };


    // Return the public methods and information.
    return {

        evaluate,

        resetSeenMessages,

        allowedSenderCount: allowedSenders.size,

    };

};


// Export the functions and constants for use in other files.
module.exports = {

    createMessageFilter,

    normalizeNumber,

    getMessageKind,

    getMessageId,

    REASONS,

};
