import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceWords, statementText } from './statement.js';

// Marta's statement for her third year, as the API sends it on 3 December 2026.
const STATEMENT = {
  employer: 'Ejemplo Consultores S.C.',
  person: { id: 2, name: 'Marta Okafor', role: 'employee' },
  start_date: '2023-10-14', rule: 'after_year', service: { years: 3, months: 1 }, year: 3, years: 4,
  anniversary: '2026-10-14', days: 16, arrives: '2026-10-14', use_by: '2027-04-14', left: 5,
  earlier: [{ year: 2, days: 1, use_by: '2026-04-14' }],
  vacation_premium: 'when_taken', issued: '2026-12-03',
};

const values = (statement, language) => Object.fromEntries(statementText(statement, language).rows.map(row => [row.label, row.value]));

test('service is counted in years and months, in both languages', () => {
  assert.equal(serviceWords({ years: 3, months: 1 }, 'es'), '3 años y 1 mes');
  assert.equal(serviceWords({ years: 1, months: 0 }, 'es'), '1 año');
  assert.equal(serviceWords({ years: 0, months: 5 }, 'en'), '5 months');
  assert.equal(serviceWords({ years: 3, months: 1 }, 'en'), '3 years and 1 month');
  assert.equal(serviceWords({ years: 0, months: 0 }, 'en'), 'Less than a month');
});

test('the Spanish statement says what article 81 asks, with Mexican dates', () => {
  const text = statementText(STATEMENT, 'es');
  assert.equal(text.title, 'Constancia de antigüedad y vacaciones');
  assert.equal(text.rows.length, 12);
  assert.deepEqual(values(STATEMENT, 'es'), {
    Patrón: 'Ejemplo Consultores S.C.',
    'Persona trabajadora': 'Marta Okafor',
    'Fecha de ingreso': '14 de octubre de 2023',
    'Antigüedad al 3 de diciembre de 2026': '3 años y 1 mes',
    'Año de servicio': '3.º, cumplido el 14 de octubre de 2026',
    'Días de vacaciones': '16 días',
    'Disponibles desde': '14 de octubre de 2026, al cumplirse el año de servicio',
    'Disfrutarlos a más tardar el': '14 de abril de 2027, dentro de los seis meses siguientes al cumplimiento del año de servicio',
    'Días pendientes de este año al 3 de diciembre de 2026': '5 días',
    'Días pendientes de años anteriores': '1 día del 2.º año, con fecha límite del 14 de abril de 2026',
    'Prima vacacional': 'Al menos el 25 % del salario de los días de vacaciones (artículo 80), que se paga al disfrutarlas.',
    'Fecha de expedición': '3 de diciembre de 2026',
  });
});

test('the English statement says the same, in the dates the rest of Tracker uses', () => {
  assert.deepEqual(values(STATEMENT, 'en'), {
    Employer: 'Ejemplo Consultores S.C.',
    Employee: 'Marta Okafor',
    'Start date': 'October 14, 2023',
    'Service on December 3, 2026': '3 years and 1 month',
    'Year of service': '3rd, completed on October 14, 2026',
    'Vacation days': '16 days',
    'Available from': 'October 14, 2026, when the year of service is complete',
    'Take them by': 'April 14, 2027, within six months of completing the year of service',
    'Days left from this year on December 3, 2026': '5 days',
    'Days left from earlier years': '1 day from the 2nd year, due by April 14, 2026',
    'Vacation premium': 'At least 25% of the wages for the vacation days (article 80), paid when the days are taken.',
    Issued: 'December 3, 2026',
  });
});

test('a statement printed ahead, without an employer, by the company’s rule and premium on anniversaries', () => {
  const ahead = {
    ...STATEMENT, employer: null, rule: 'from_start', year: 5, anniversary: '2028-10-14', days: 20, arrives: '2027-10-14', use_by: '2029-04-14',
    left: null, earlier: [], vacation_premium: 'on_anniversary',
  };
  const es = values(ahead, 'es');
  assert.equal(es.Patrón, null);
  assert.equal(es['Año de servicio'], '5.º, se cumple el 14 de octubre de 2028');
  assert.equal(es['Disponibles desde'], '14 de octubre de 2027, al comenzar el año de servicio, por política de la empresa');
  assert.equal(es['Días pendientes de este año al 3 de diciembre de 2026'], 'Aún no están disponibles; lo estarán desde el 14 de octubre de 2027');
  assert.equal(es['Días pendientes de años anteriores'], 'Ninguno');
  assert.match(es['Prima vacacional'], /en cada aniversario\.$/);
  const en = values(ahead, 'en');
  assert.equal(en['Year of service'], '5th, completes on October 14, 2028');
  assert.equal(en['Days left from this year on December 3, 2026'], 'Not available yet; available from October 14, 2027');
  assert.equal(en['Days left from earlier years'], 'None');
  assert.match(en['Vacation premium'], /paid on each anniversary\.$/);
});
