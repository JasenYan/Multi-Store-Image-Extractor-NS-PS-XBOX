'use strict';

const LANGUAGE_KEY = 'store_image_extractor_language';
const languageNames = {
  'zh-CN': '简体中文', en: 'English', ja: '日本語', 'zh-TW': '繁體中文',
  ko: '한국어', ru: 'Русский', es: 'Español'
};
let language = 'en';

function matchLanguage(locale) {
  const [base, ...subtags] = locale.toLowerCase().replaceAll('_', '-').split('-');
  if (base === 'zh') {
    if (subtags.includes('hans')) return 'zh-CN';
    return subtags.some(tag => ['hant', 'tw', 'hk', 'mo'].includes(tag)) ? 'zh-TW' : 'zh-CN';
  }
  return Object.hasOwn(languageNames, base) ? base : null;
}

function t(key, ...values) {
  return translations[language][key].replace(/\{(\d+)\}/g, (_, index) => values[index] ?? '');
}

class LocalizedError extends Error {
  constructor(key, ...values) {
    super(t(key, ...values));
    this.key = key;
    this.values = values;
  }
}

function errorText(error) {
  return error instanceof LocalizedError ? t(error.key, ...error.values) : error.message || String(error);
}

function initializeLanguage(onChange) {
  const selector = document.getElementById('language');
  selector.add(new Option('', 'auto'));
  for (const [code, name] of Object.entries(languageNames)) {
    const option = new Option(name, code);
    option.lang = code;
    selector.add(option);
  }
  const saved = localStorage.getItem(LANGUAGE_KEY);
  selector.value = Object.hasOwn(languageNames, saved) ? saved : 'auto';

  function applyLanguage() {
    const browserLocales = [chrome.i18n.getUILanguage(), ...navigator.languages];
    language = selector.value === 'auto'
      ? browserLocales.map(matchLanguage).find(Boolean) || 'en'
      : selector.value;
    document.documentElement.lang = language;
    document.title = t('title');
    selector.options[0].textContent = t('auto');
    for (const element of document.querySelectorAll('[data-i18n]')) {
      element.textContent = t(element.dataset.i18n);
    }
    for (const [dataKey, attribute] of [['placeholder', 'placeholder'], ['label', 'aria-label']]) {
      for (const element of document.querySelectorAll('[data-' + dataKey + ']')) {
        element.setAttribute(attribute, t(element.dataset[dataKey]));
      }
    }
    onChange();
  }

  selector.addEventListener('change', () => {
    localStorage.setItem(LANGUAGE_KEY, selector.value);
    applyLanguage();
  });
  applyLanguage();
}
