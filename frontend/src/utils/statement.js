import { dateText, ordinal } from './timeOff.js';

// The yearly statement article 81 asks employers to give each person, worded in Spanish and in
// English. The API works out every figure and date (GET /api/time-off/statement); this only puts
// them into words, in Mexico's Spanish and in the English the rest of Tracker uses.
export const LANGUAGES = [
  { id: 'es', locale: 'es-MX', name: 'Español' },
  { id: 'en', locale: 'en-US', name: 'English' },
];

const WORDS = {
  es: {
    title: 'Constancia de antigüedad y vacaciones',
    law: 'Artículo 81 de la Ley Federal del Trabajo',
    intro: 'Se hace constar la antigüedad de la persona trabajadora y, de acuerdo con ella, el periodo de vacaciones que le corresponde y la fecha en que deberá disfrutarlo.',
    employer: 'Patrón',
    employee: 'Persona trabajadora',
    start: 'Fecha de ingreso',
    service: (date) => `Antigüedad al ${date}`,
    year: 'Año de servicio',
    days: 'Días de vacaciones',
    arrives: 'Disponibles desde',
    useBy: 'Disfrutarlos a más tardar el',
    left: (date) => `Días pendientes de este año al ${date}`,
    earlier: 'Días pendientes de años anteriores',
    premium: 'Prima vacacional',
    issued: 'Fecha de expedición',
    day: ['día', 'días'],
    years: ['año', 'años'],
    months: ['mes', 'meses'],
    and: 'y',
    lessThanMonth: 'Menos de un mes',
    nth: (n) => `${n}.º`,
    completed: (date) => `cumplido el ${date}`,
    completes: (date) => `se cumple el ${date}`,
    afterYear: 'al cumplirse el año de servicio',
    fromStart: 'al comenzar el año de servicio, por política de la empresa',
    sixMonths: 'dentro de los seis meses siguientes al cumplimiento del año de servicio',
    notYet: (date) => `Aún no están disponibles; lo estarán desde el ${date}`,
    fromYear: (days, year, date) => `${days} del ${year} año, con fecha límite del ${date}`,
    none: 'Ninguno',
    premiumText: {
      when_taken: 'Al menos el 25 % del salario de los días de vacaciones (artículo 80), que se paga al disfrutarlas.',
      on_anniversary: 'Al menos el 25 % del salario de los días de vacaciones (artículo 80), que se paga en cada aniversario.',
    },
    employerSignature: 'Por el patrón: nombre y firma',
    employeeSignature: 'Recibí: firma de la persona trabajadora',
    blank: 'En blanco, para llenarse a mano',
  },
  en: {
    title: 'Statement of service and vacation',
    law: 'Article 81 of the Ley Federal del Trabajo',
    intro: 'This states the employee’s service and, by it, the vacation days they are due and the date by which to take them.',
    employer: 'Employer',
    employee: 'Employee',
    start: 'Start date',
    service: (date) => `Service on ${date}`,
    year: 'Year of service',
    days: 'Vacation days',
    arrives: 'Available from',
    useBy: 'Take them by',
    left: (date) => `Days left from this year on ${date}`,
    earlier: 'Days left from earlier years',
    premium: 'Vacation premium',
    issued: 'Issued',
    day: ['day', 'days'],
    years: ['year', 'years'],
    months: ['month', 'months'],
    and: 'and',
    lessThanMonth: 'Less than a month',
    nth: (n) => ordinal(n),
    completed: (date) => `completed on ${date}`,
    completes: (date) => `completes on ${date}`,
    afterYear: 'when the year of service is complete',
    fromStart: 'as the year of service begins, by company policy',
    sixMonths: 'within six months of completing the year of service',
    notYet: (date) => `Not available yet; available from ${date}`,
    fromYear: (days, year, date) => `${days} from the ${year} year, due by ${date}`,
    none: 'None',
    premiumText: {
      when_taken: 'At least 25% of the wages for the vacation days (article 80), paid when the days are taken.',
      on_anniversary: 'At least 25% of the wages for the vacation days (article 80), paid on each anniversary.',
    },
    employerSignature: 'For the employer: name and signature',
    employeeSignature: 'Received by the employee: signature',
    blank: 'Blank, to fill in by hand',
  },
};

const counted = (n, [one, many]) => `${n} ${Math.abs(n) === 1 ? one : many}`;

// Years and months of service: "3 años y 1 mes", "3 years and 1 month".
export function serviceWords({ years, months }, language) {
  const words = WORDS[language];
  const parts = [years ? counted(years, words.years) : null, months ? counted(months, words.months) : null].filter(Boolean);
  return parts.length ? parts.join(` ${words.and} `) : words.lessThanMonth;
}

// The statement in one language: its title, the law it follows, what it states, and its rows of
// label and value. A value of null is a line left blank to fill in by hand, as the employer's name
// is until an administrator adds it.
export function statementText(statement, language) {
  const words = WORDS[language];
  const { locale } = LANGUAGES.find(item => item.id === language);
  const date = (iso) => dateText(iso, { locale });
  const days = (n) => counted(n, words.day);
  const { issued, anniversary } = statement;
  return {
    title: words.title,
    law: words.law,
    intro: words.intro,
    rows: [
      { label: words.employer, value: statement.employer },
      { label: words.employee, value: statement.person.name },
      { label: words.start, value: date(statement.start_date) },
      { label: words.service(date(issued)), value: serviceWords(statement.service, language) },
      { label: words.year, value: `${words.nth(statement.year)}, ${anniversary <= issued ? words.completed(date(anniversary)) : words.completes(date(anniversary))}` },
      { label: words.days, value: days(statement.days) },
      { label: words.arrives, value: `${date(statement.arrives)}, ${statement.rule === 'from_start' ? words.fromStart : words.afterYear}` },
      { label: words.useBy, value: `${date(statement.use_by)}, ${words.sixMonths}` },
      { label: words.left(date(issued)), value: statement.left === null ? words.notYet(date(statement.arrives)) : days(statement.left) },
      {
        label: words.earlier,
        value: statement.earlier.length
          ? statement.earlier.map(row => words.fromYear(days(row.days), words.nth(row.year), date(row.use_by))).join('; ')
          : words.none,
      },
      { label: words.premium, value: words.premiumText[statement.vacation_premium] ?? words.premiumText.when_taken },
      { label: words.issued, value: date(issued) },
    ],
    blank: words.blank,
    signatures: { employer: words.employerSignature, employee: words.employeeSignature },
  };
}
