
/**
 * WhatsApp Bot (Member 3)
 *
 * This file acts as the public entry point for the WhatsApp bot module.
 *
 * Other parts of the backend can import the functions and constants
 * from this file instead of directly importing wa.client.js.
 *
 *
 * FILE STRUCTURE:
 *
 * wa.client.js
 *   Handles the WhatsApp Web client.
 *   Manages QR code, pairing, connection status, sending messages,
 *   logout, and automatic reconnection.
 *
 * filters.js
 *   Checks which incoming WhatsApp messages are allowed.
 *   Filters unauthorized senders, group messages, duplicates,
 *   and unsupported message types.
 *
 * replies.js
 *   Contains the wording and formatting of outgoing bot replies.
 *
 * messageHandler.js
 *   Handles incoming text and voice messages.
 *   Passes messages to the appropriate processor and sends replies.
 *   Does not directly access the database.
 *
 * whatsapp.routes.js
 *   Provides owner-only administrative API routes.
 *   Handles connection, QR code, pairing, and logout operations.
 *
 *
 * AI INTEGRATION:
 *
 * Member 2 connects the AI processing logic using configureProcessors().
 *
 * The configured processors are responsible for processing messages
 * and applying transactions through ledger.service.applyTransaction().
 *
 * The WhatsApp bot itself does not directly create or modify ledger entries.
 */


// Import the required constants and functions
// from the WhatsApp client implementation.
const {

    // Represents the different WhatsApp connection states.
    STATUS,


    // Initializes the WhatsApp client and starts the connection process.
    initializeWhatsApp,


    // Returns the current WhatsApp connection status.
    getWhatsAppStatus,


    // Returns the QR code required to connect WhatsApp Web.
    getWhatsAppQr,


    // Generates a pairing code for WhatsApp authentication.
    requestPairingCode,


    // Sends a WhatsApp message to the specified recipient.
    sendWhatsAppMessage,


    // Logs out the connected WhatsApp account.
    logoutWhatsApp,


    // Shuts down the WhatsApp client safely.
    shutdownWhatsApp,


    // Configures the AI processors used to handle incoming messages.
    configureProcessors,


    // Checks whether the WhatsApp client is currently ready.
    isReady,

} = require('./wa.client');



// Export the WhatsApp client functions and constants.
// Other backend modules can access them through this file.
module.exports = {


    // WhatsApp connection status constants.
    STATUS,


    // WhatsApp client initialization.
    initializeWhatsApp,


    // Get the current connection status.
    getWhatsAppStatus,


    // Get the WhatsApp QR code.
    getWhatsAppQr,


    // Request a WhatsApp pairing code.
    requestPairingCode,


    // Send a WhatsApp message.
    sendWhatsAppMessage,


    // Log out from WhatsApp.
    logoutWhatsApp,


    // Shut down the WhatsApp client.
    shutdownWhatsApp,


    // Configure the AI message processors.
    configureProcessors,


    // Check whether WhatsApp is ready.
    isReady,

};
