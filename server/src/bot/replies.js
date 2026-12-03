
// Replies used by the Munim AI WhatsApp bot.
//
// All outgoing bot messages are maintained in this file.
//
// This makes it easier to change the wording of replies
// without modifying the message handler or other files.
//
// Member 2 (AI module) can also reuse these functions
// to maintain consistent replies throughout the application.



/**
 * Returns a message when the AI text parser is not connected.
 *
 * This reply informs the user that their message was received,
 * but the AI processing functionality is not available yet.
 */
const aiNotConnected = () => {

    const message =
        'Munim AI received this message, but the AI parser is not connected yet. Nothing was recorded.';

    return message;

};



/**
 * Returns a message when voice-to-text functionality
 * is not connected.
 *
 * This reply is used when the user sends a voice note
 * but the speech-to-text processor is unavailable.
 */
const voiceAiNotConnected = () => {

    const message =
        'Voice note received, but speech-to-text is not connected yet. Nothing was recorded.';

    return message;

};



/**
 * Returns a message when the user sends an unsupported
 * WhatsApp message type.
 *
 * Currently supported:
 * 1. Text messages
 * 2. Voice notes
 */
const unsupportedType = () => {

    const message =
        'Munim AI reads text messages and voice notes only.';

    return message;

};



/**
 * Returns a message when a voice note cannot be downloaded.
 *
 * The user is requested to send the voice note again.
 */
const downloadFailed = () => {

    const message =
        'Your voice note could not be downloaded. Please send it again.';

    return message;

};



/**
 * Returns a message when something goes wrong
 * while processing an incoming WhatsApp message.
 *
 * This is a general error message shown to the user.
 */
const processingFailed = () => {

    const message =
        'Something went wrong while reading that message. Please try again.';

    return message;

};



/**
 * Returns a message when the WhatsApp bot
 * has not been configured properly.
 *
 * The user is requested to contact the shop owner.
 */
const notConfigured = () => {

    const message =
        'This bot is not configured yet. Please contact the shop owner.';

    return message;

};



/**
 * Generates a balance update message for a customer.
 *
 * @param {string} contactName
 * Name of the customer whose balance has been updated.
 *
 * @param {number} balancePaise
 * Customer balance represented in paise.
 *
 * Examples:
 *
 * balancePaise = 0
 * → Customer ka hisaab barabar hai (₹0).
 *
 * balancePaise = 50000
 * → Customer se ₹500 lena hai.
 *
 * balancePaise = -50000
 * → Customer ko ₹500 dena hai.
 *
 *
 * IMPORTANT:
 * The balance is stored in paise to maintain accuracy.
 * It is converted into rupees only when generating the reply.
 */
const updatedBalance = (contactName, balancePaise) => {


    // Use the provided contact name.
    // If no name is available, use Customer as the default.
    const name = contactName || 'Customer';



    // Convert the balance from paise into rupees.
    //
    // Math.abs() ensures that the displayed amount
    // is always positive.
    //
    // The direction of the balance is handled separately below.
    const amount = (

        Math.abs(balancePaise) / 100

    ).toLocaleString(

        'en-IN',

        {

            // Display a maximum of two decimal places.
            maximumFractionDigits: 2,

        }

    );



    // Case 1:
    // The balance is zero.
    //
    // This means the customer's account is settled
    // and neither side owes money.
    if (balancePaise === 0) {

        return `Naya balance: ${name} ka hisaab barabar hai (₹0).`;

    }



    // Case 2:
    // The balance is positive.
    //
    // This means money has to be collected from the customer.
    if (balancePaise > 0) {

        return `Naya balance: ${name} se ₹${amount} lena hai.`;

    }



    // Case 3:
    // The balance is negative.
    //
    // This means the shop owner has to pay the customer.
    return `Naya balance: ${name} ko ₹${amount} dena hai.`;

};



// Export all reply functions.
//
// Other modules can import these functions
// and use them whenever a WhatsApp reply is required.
module.exports = {


    // Reply when the AI text parser is not connected.
    aiNotConnected,


    // Reply when voice-to-text is not connected.
    voiceAiNotConnected,


    // Reply for unsupported WhatsApp message types.
    unsupportedType,


    // Reply when downloading a voice note fails.
    downloadFailed,


    // Reply when message processing fails.
    processingFailed,


    // Reply when the bot is not configured.
    notConfigured,


    // Generate a customer balance update message.
    updatedBalance,

};
