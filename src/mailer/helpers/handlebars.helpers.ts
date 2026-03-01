import moment from 'moment';
import Handlebars from 'handlebars';

export function registerHandlebarHelpers(lang: Record<string, any>) {
  Handlebars.registerHelper('lang', (key: string, options: any) => {
    const scope: string = options.data?.root?.scope || '';
    const locale: string = options.data?.root?.locale || 'en';

    let namespace = 'NEW_ORDER';
    if (scope.includes('store/order/statusUpdated') && options.data?.root?.currentStatus === 'New Order') {
      namespace = 'NEW_ORDER';
    } else if (scope.includes('store/order/statusUpdated')) {
      namespace = 'ORDER_STATUS';
    } else if (scope.includes('store/cart/abandoned')) {
      namespace = 'ABANDONED';
    } else if (scope.includes('store/order/reviewRatings')) {
      namespace = 'REVIEW_RATINGS';
    } else if (scope.includes('store/order/pickupinfo/updated')) {
      namespace = 'PICKUP_STATUS_CHANGES';
    }
    
    const fullKey = `${namespace}.${key}`;
    const keys = fullKey.split('.');
    let template: any = lang[locale];

    for (const k of keys) {
      template = template?.[k];
      if (!template) break;
    }

    if (!template) {
      console.warn(`Missing translation for key: ${fullKey} in ${locale}`);
      return fullKey;
    }

    if (typeof template === 'string' && template.includes('{{')) {
      return Handlebars.compile(template)(options.hash || {});
    }
    return template;
  });

  Handlebars.registerHelper('JSONparseSafe', function (context, options) {
    try {
      const obj = JSON.parse(context);
      return options.fn(obj);
    } catch (e) {
      return options.inverse(this);
    }
  });
  Handlebars.registerHelper('ifCond', function (v1, operator, v2, options) {
    const operators = {
      '==': (l, r) => l == r,
      '===': (l, r) => l === r,
      '!=': (l, r) => l != r,
      '!==': (l, r) => l !== r,
      '<': (l, r) => l < r,
      '<=': (l, r) => l <= r,
      '>': (l, r) => l > r,
      '>=': (l, r) => l >= r,
    };

    const fn = options && options.fn;
    const inverse = options && options.inverse;

    const result = operators[operator] ? operators[operator](v1, v2) : false;

    if (fn && inverse) {
      return result ? fn(this) : inverse(this);
    } else {
      return result;
    }
  });
  Handlebars.registerHelper('ifEquals', function (arg1, arg2, options) {
    const fn = options && options.fn;
    const inverse = options && options.inverse;
    const isEqual = arg1 === arg2;
    if (fn && inverse) {
      return isEqual ? fn(this) : inverse(this);
    } else {
      return isEqual;
    }
  });

  Handlebars.registerHelper('or', function () {
    const args = Array.prototype.slice.call(arguments, 0, -1);
    return args.some(Boolean);
  });

  Handlebars.registerHelper('eq', function (a, b) {
    return a === b;
  });

  Handlebars.registerHelper('for', function (from, to, block) {
    let accum = '';
    for (let i = from; i <= to; i++) {
      accum += block.fn(i);
    }
    return accum;
  });

  Handlebars.registerHelper('formatCurrency', function (amount, currencyCode) {
    const num = parseFloat(amount || '0');
    const symbol = currencyCode === 'USD' ? 'USD ' : 'QAR ';
    return `${symbol}${num.toFixed(2)}`;
  });

  Handlebars.registerHelper('formatDate', function (dateInput: string | Date) {
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return dateInput;

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();

    return `${day}/${month}/${year}`;
  });

  Handlebars.registerHelper('formatDateWithMonth', function (dateStr: string) {
    const parsed = moment(dateStr, 'DD/MM/YYYY HH:mm:ss', true);
    return parsed.isValid() ? parsed.format('dddd, MMMM Do, YYYY') : dateStr;
  });

  Handlebars.registerHelper('strReplace', function (str, find, replace) {
    if (typeof str !== 'string') return str;
    const regex = new RegExp(find, 'g');
    return str.replace(regex, replace);
  });

  Handlebars.registerHelper('ifNotEquals', function (arg1, arg2, options) {
    return arg1 !== arg2;
  });

  Handlebars.registerHelper('ifGreaterThan', function (v1, v2, options) {
    return v1 > v2;
  });

  Handlebars.registerHelper('fallback', function (primary, fallback) {
    return primary || fallback;
  });

  Handlebars.registerHelper('ifNotEqualsTemplate', function (arg1, arg2, options) {
  return arg1 !== arg2 ? options.fn(this) : undefined;
  });

  Handlebars.registerHelper(
    'localeStyle',
    function (type: 'dir' | 'align' | 'margin' | 'float', locale: string) {
      const isRTL = locale === 'ar';

      const map: Record<string, string> = {
        dir: isRTL ? 'rtl' : 'ltr',
        align: isRTL ? 'right' : 'left',
        margin: isRTL ? 'margin-right' : 'margin-left',
        float: isRTL ? 'right' : 'left',
      };

      return map[type] || '';
    },
  );

  Handlebars.registerHelper('formatLocation', function (location: string) {
    if (typeof location !== 'string') return location;

    const lowerCaseLoc = location.toLowerCase();

    if (lowerCaseLoc.includes('arrival')) {
      return 'Arrivals';
    } else if (lowerCaseLoc.includes('departure')) {
      return 'Departures / Transit';
    } else {
      return location; // Keep office locations as is
    }
  });

  Handlebars.registerHelper("customLocaleStyle", function (prop, value, locale, targetLocale, options) {
  // if locale matches → return style string
  if (locale && targetLocale && locale.startsWith(targetLocale)) {
    return `${prop}: ${value};`;
  }
  return "";
});

}

