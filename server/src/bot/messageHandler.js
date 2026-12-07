
// Import the file system module to handle audio files.
const fs = require('node:fs/promises');


// Import the path module to create safe file paths.
const path = require('node:path');


// Import predefined WhatsApp reply messages.
const replies = require('./replies');



/**
 * WhatsApp Message Handler
 *
 * This file is responsible for handling incoming WhatsApp messages.
 *
 * It supports two types of messages:
 *
 * 1. Text messages
 * 2. Voice messages
 *
 *
 * WORKING:
 *
 * Incoming WhatsApp message
 *          |
 *          v
 *     Message Handler
 *          |
 *          v
 *   Identify Message Type
 *          |
 *     _____|_____
 *    |           |
 *    v           v
 *   Text        Voice
 *    |           |
 *    v           v
 * AI Processor  Download Audio
 *    |           |
 *    v           v
 * Process Text  Save Audio File
 *    |           |
 *    |           v
 *    |       Voice Processor
 *    |           |
 *    |___________|
 *          |
 *          v
 *     Send Reply
 *
 *
 * IMPORTANT:
 *
 * This file does not directly access MongoDB or the ledger.
 *
 * The injected processing services are responsible for:
 * - Voice transcription
 * - AI-based message parsing
 * - Understanding user commands
 * - Performing ledger operations when required
 *
 *
 * PAYLOAD CONTRACT:
 *
 * Text message:
 * {
 *   text,
 *   source: 'WHATSAPP',
 *   waMessageId,
 *   from
 * }
 *
 * Voice message:
 * {
 *   audioPath,
 *   mimetype,
 *   durationSeconds,
 *   source: 'WHATSAPP',
 *   waMessageId,
 *   from,
 *   receivedAt
 * }
 *
 *
 * The processor can return an object containing:
 * {
 *   reply,
 *   handled,
 *   ...
 * }
 *
 * If a reply is provided, it is sent back to the sender.
 */



// Supported audio MIME types and their file extensions.
const MIME_EXTENSIONS = {

    'audio/ogg': 'ogg',

    'audio/mpeg': 'mp3',

    'audio/mp4': 'm4a',

    'audio/webm': 'webm',

    'audio/wav': 'wav',

    'audio/x-wav': 'wav',

    'audio/amr': 'amr',

};



/**
 * Finds the correct file extension from an audio MIME type.
 *
 * Example:
 * audio/ogg  → ogg
 * audio/mpeg → mp3
 * audio/mp4  → m4a
 *
 * If the MIME type is not available in the predefined list,
 * the function attempts to extract the extension from the MIME type.
 */
const extensionFor = (mimetype = '') => {

    // Convert the MIME type into a string.
    const mimeTypeString = String(mimetype);


    // Remove additional MIME parameters after the semicolon.
    const mimeTypeWithoutParameters = mimeTypeString.split(';')[0];


    // Remove unnecessary spaces and convert to lowercase.
    const base = mimeTypeWithoutParameters.trim().toLowerCase();


    // Check whether the MIME type exists in our predefined list.
    if (MIME_EXTENSIONS[base]) {

        return MIME_EXTENSIONS[base];

    }


    // Extract the extension from the MIME type.
    const extractedExtension = base.split('/')[1];


    // Return the extracted extension or 'bin' as a fallback.
    return extractedExtension || 'bin';

};



/**
 * Generates a safe and predictable filename for an audio file.
 *
 * The WhatsApp message ID is used to create a unique filename.
 *
 * Special characters are replaced with underscores
 * to avoid problems while saving files.
 */
const fileNameFor = (messageId, mimetype) => {

    // Convert the message ID into a string.
    const messageIdString = String(messageId);


    // Replace unsafe characters with underscores.
    const safeMessageId = messageIdString.replace(
        /[^a-zA-Z0-9._-]/g,
        '_'
    );


    // Find the appropriate audio file extension.
    const extension = extensionFor(mimetype);


    // Create the final filename.
    const fileName = `${safeMessageId}.${extension}`;


    return fileName;

};



/**
 * Creates and configures the WhatsApp message handler.
 *
 * Dependencies are injected so that this module can be tested
 * independently without requiring a real WhatsApp connection.
 *
 * @param {object} options
 *
 * @param {Function} sendMessage
 * Sends a WhatsApp message to a particular recipient.
 *
 * @param {Function} processTextCommand
 * Processes incoming text messages using the AI module.
 *
 * @param {Function} processVoiceNote
 * Processes incoming voice messages using the AI module.
 *
 * @param {string} mediaDirectory
 * Directory where downloaded voice notes are temporarily stored.
 *
 * @param {Function} downloadMedia
 * Downloads voice media from WhatsApp.
 *
 * @param {object} log
 * Logger used to display errors.
 *
 * @param {boolean} keepAudioFiles
 * Determines whether downloaded audio files should be retained.
 */
const createMessageHandler = ({

    sendMessage,

    processTextCommand,

    processVoiceNote,

    mediaDirectory,

    downloadMedia = (message) => message.downloadMedia(),

    log = console,

    keepAudioFiles = false,

}) => {



    // Validate the sendMessage dependency.
    if (typeof sendMessage !== 'function') {

        throw new Error('sendMessage is required');

    }



    /**
     * Sends a reply to a WhatsApp user.
     *
     * Empty messages are ignored.
     * Only valid, non-empty string replies are sent.
     */
    const replyWith = async (to, text) => {


        // Check whether the reply exists.
        if (!text) {

            return;

        }


        // Make sure the reply is a string.
        if (typeof text !== 'string') {

            return;

        }


        // Ignore replies containing only whitespace.
        if (!text.trim()) {

            return;

        }


        // Send the final reply through the WhatsApp client.
        await sendMessage(to, text);

    };



    /**
     * Downloads and saves an incoming WhatsApp voice note.
     *
     * The audio is downloaded from WhatsApp and stored
     * temporarily in the configured media directory.
     *
     * Returns:
     * {
     *   filePath,
     *   mimetype
     * }
     *
     * If downloading fails or media data is unavailable,
     * the function returns null.
     */
    const saveVoiceNote = async (message, messageId) => {


        // Download the voice message from WhatsApp.
        const media = await downloadMedia(message);


        // Check whether the downloaded media contains actual data.
        if (!media?.data) {

            return null;

        }


        // Create the media directory if it does not already exist.
        await fs.mkdir(

            mediaDirectory,

            {
                recursive: true,
            }

        );


        // Generate a safe filename using the WhatsApp message ID.
        const fileName = fileNameFor(

            messageId,

            media.mimetype

        );


        // Create the complete path where the audio will be stored.
        const filePath = path.join(

            mediaDirectory,

            fileName

        );


        // Convert the downloaded Base64 data into a Buffer.
        const audioBuffer = Buffer.from(

            media.data,

            'base64'

        );


        // Write the audio buffer to the specified file.
        await fs.writeFile(

            filePath,

            audioBuffer

        );


        // Return the saved audio file information.
        return {

            filePath,

            mimetype: media.mimetype || null,

        };

    };



    /**
     * Handles incoming text messages.
     *
     * The text is extracted from the WhatsApp message
     * and passed to the configured text processor.
     */
    const handleText = async ({ message, messageId, from, senderNumber }) => {


        // Prepare the payload for the AI text processor.
        const payload = {

            // Actual text received from WhatsApp.
            text: message.body,

            // Identifies WhatsApp as the message source.
            source: 'WHATSAPP',

            // Unique WhatsApp message ID.
            waMessageId: messageId,

            // WhatsApp sender's chat ID.
            from,

            senderNumber,

        };


        // Send the text payload to the AI processing service.
        const result = await processTextCommand(payload);


        // Send the processor's reply back to the sender.
        await replyWith(

            from,

            result?.reply

        );


        // Return the processing result to the caller.
        return {

            outcome: 'text_processed',

            payload,

            result,

        };

    };



    /**
     * Handles incoming WhatsApp voice notes.
     *
     * The voice note is downloaded, saved temporarily,
     * and passed to the configured voice processor.
     *
     * The processor can perform transcription and AI parsing.
     */
    const handleVoice = async ({ message, messageId, from, senderNumber }) => {


        // Download and save the incoming voice note.
        const saved = await saveVoiceNote(

            message,

            messageId

        );


        // Check whether the voice note was downloaded successfully.
        if (!saved) {


            // Inform the sender that the download was unsuccessful.
            await replyWith(

                from,

                replies.downloadFailed()

            );


            // Return the download failure information.
            return {

                outcome: 'voice_download_failed',

                waMessageId: messageId,

                from,

            };

        }



        // Prepare the voice message payload for the AI processor.
        const payload = {

            // Location of the temporarily saved audio file.
            audioPath: saved.filePath,

            // MIME type of the downloaded audio.
            mimetype: saved.mimetype,

            // Duration of the voice message in seconds.
            durationSeconds: message.duration ?? null,

            // Identifies WhatsApp as the message source.
            source: 'WHATSAPP',

            // Unique WhatsApp message ID.
            waMessageId: messageId,

            // WhatsApp sender's chat ID.
            from,

            senderNumber,

            // Timestamp when the voice message was received.
            receivedAt: new Date().toISOString(),

        };



        try {


            // Pass the voice payload to the configured AI processor.
            const result = await processVoiceNote(payload);


            // Send the generated reply back to the WhatsApp sender.
            await replyWith(

                from,

                result?.reply

            );


            // Return the processing result.
            return {

                outcome: 'voice_processed',

                payload,

                result,

            };


        } finally {


            // Remove the temporary audio file after processing.
            //
            // If keepAudioFiles is true, the file is retained.
            // Otherwise, it is deleted to protect user privacy.
            if (!keepAudioFiles) {


                await fs.unlink(saved.filePath).catch(() => {});


            }

        }

    };



    /**
     * Main message handling function.
     *
     * Receives an accepted WhatsApp message and decides
     * whether it should be processed as text or voice.
     *
     * Unsupported message types are rejected.
     */
    const handle = async ({ message, kind, messageId, senderNumber }) => {


        // Extract the sender's WhatsApp chat ID.
        const from = String(message.fromMe ? message.to || '' : message.from || '');



        try {


            // Check whether the incoming message is a text message.
            if (kind === 'text') {


                // Process the text message.
                return await handleText({

                    message,

                    messageId,

                    from,

                    senderNumber: senderNumber || from,

                });

            }



            // Check whether the incoming message is a voice message.
            if (kind === 'voice') {


                // Process the voice message.
                return await handleVoice({

                    message,

                    messageId,

                    from,

                    senderNumber: senderNumber || from,

                });

            }



            // Handle unsupported message types.
            await replyWith(

                from,

                replies.unsupportedType()

            );


            // Return information about the unsupported message.
            return {

                outcome: 'unsupported',

                kind,

                waMessageId: messageId,

            };


        } catch (error) {


            // Log the error for debugging and monitoring.
            log.error(

                `  ✖ WhatsApp handler failed for ${messageId}: ${error.message}`

            );


            // Inform the sender that message processing failed.
            //
            // The catch prevents a failed reply attempt from
            // causing another unhandled error.
            await replyWith(

                from,

                replies.processingFailed()

            ).catch(() => {});


            // Return the error information to the caller.
            return {

                outcome: 'error',

                waMessageId: messageId,

                error: error.message,

            };

        }

    };



    // Return the public methods of the message handler.
    return {

        handle,

        saveVoiceNote,

    };

};



// Export the message handler and helper functions.
module.exports = {

    // Creates a new WhatsApp message handler.
    createMessageHandler,


    // Finds the correct extension for an audio MIME type.
    extensionFor,


    // Generates a safe filename for an audio file.
    fileNameFor,

};
