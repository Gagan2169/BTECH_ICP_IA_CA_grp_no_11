/**
 * Every outgoing bot message lives here, so wording changes in one place and
 * the AI module (Member 2) can reuse the same voice.
 */

const aiNotConnected = () =>
  'Munim AI received this message, but the AI parser is not connected yet. Nothing was recorded.';

const voiceAiNotConnected = () =>
  'Voice note received, but speech-to-text is not connected yet. Nothing was recorded.';

const unsupportedType = () => 'Munim AI reads text messages and voice notes only.';

const downloadFailed = () => 'Your voice note could not be downloaded. Please send it again.';

const processingFailed = () => 'Something went wrong while reading that message. Please try again.';

const notConfigured = () => 'This bot is not configured yet. Please contact the shop owner.';

const updatedBalance = (contactName, balancePaise) => {
  const name = contactName || 'Customer';
  const amount = (Math.abs(balancePaise) / 100).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  });

  if (balancePaise === 0) return `Naya balance: ${name} ka hisaab barabar hai (₹0).`;
  if (balancePaise > 0) return `Naya balance: ${name} se ₹${amount} lena hai.`;
  return `Naya balance: ${name} ko ₹${amount} dena hai.`;
};

module.exports = {
  aiNotConnected,
  voiceAiNotConnected,
  unsupportedType,
  downloadFailed,
  processingFailed,
  notConfigured,
  updatedBalance,
};
