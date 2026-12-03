'use strict';

/**
 * replies.js
 * All user-facing WhatsApp reply text lives here.
 * Language is chosen with REPLY_LANGUAGE=hinglish | en (default: hinglish).
 *
 * Usage: reply('voiceReceived')  |  reply('audioTooLong', { maxSeconds: 120 })
 */

const TEMPLATES = {
  hinglish: {
    help:
      '🙏 Namaste! Main *Munim AI* hoon, aapka Voice Note Khata.\n\n' +
      '🎙️ Bas voice note bhejiye, jaise: _"Ramesh ko 500 rupaye udhaar diye"_\n' +
      '✍️ Ya seedha text mein likhiye.\n\n' +
      'Commands:\n' +
      '/help - yeh message\n' +
      '/ping - bot chal raha hai ya nahi',
    pong: '🏓 Pong! Bot chal raha hai ✅',
    voiceReceived: '🎙️ Voice note mil gaya! Samajh raha hoon, thoda ruko...',
    unsupported: '⚠️ Abhi main sirf text aur voice note samajh sakta hoon.',
    audioTooLong:
      '⚠️ Voice note bahut lamba hai (max {maxSeconds} seconds). Chhota note bhejiye.',
    mediaTooLarge: '⚠️ Audio file bahut badi hai (max {maxMb} MB).',
    downloadFailed: '❌ Voice note download nahi ho paya. Please dobara bhejiye.',
    processingError: '❌ Kuch gadbad ho gayi. Thodi der baad dobara try kijiye.',
    unauthorized: '🚫 Yeh number authorized nahi hai.',
    noPipeline: '🛠️ Bot abhi setup ho raha hai. Thodi der baad try kijiye.',
  },

  en: {
    help:
      '🙏 Hello! I am *Munim AI*, your Voice Note Khata.\n\n' +
      '🎙️ Just send a voice note, e.g. _"Gave Ramesh 500 rupees on credit"_\n' +
      '✍️ Or type it as text.\n\n' +
      'Commands:\n' +
      '/help - show this message\n' +
      '/ping - check if the bot is alive',
    pong: '🏓 Pong! The bot is running ✅',
    voiceReceived: '🎙️ Got your voice note! Processing it, please wait...',
    unsupported: '⚠️ I can only understand text and voice notes right now.',
    audioTooLong:
      '⚠️ This voice note is too long (max {maxSeconds} seconds). Please send a shorter one.',
    mediaTooLarge: '⚠️ This audio file is too large (max {maxMb} MB).',
    downloadFailed: '❌ Could not download the voice note. Please send it again.',
    processingError: '❌ Something went wrong. Please try again in a while.',
    unauthorized: '🚫 This number is not authorized.',
    noPipeline: '🛠️ The bot is still being set up. Please try again later.',
  },
};

function getLanguage() {
  const lang = (process.env.REPLY_LANGUAGE || 'hinglish').toLowerCase();
  return TEMPLATES[lang] ? lang : 'hinglish';
}

/**
 * Returns the reply text for a key, replacing {placeholders} from vars.
 */
function reply(key, vars = {}) {
  const dictionary = TEMPLATES[getLanguage()];
  const template = dictionary[key] ?? TEMPLATES.hinglish[key];
  if (!template) throw new Error(`Unknown reply key: ${key}`);

  return template.replace(/\{(\w+)\}/g, (match, name) =>
    vars[name] !== undefined ? String(vars[name]) : match
  );
}

module.exports = { reply, TEMPLATES };
