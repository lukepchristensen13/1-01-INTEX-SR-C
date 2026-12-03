// Choices for the inquiry form, shared by the public form, the admin CRM and the CSV export.

const SUPPORT_TYPES = {
  funding: 'Funding',
  student_projects: 'Student projects',
  mentoring: 'Mentoring',
  expertise: 'Expertise',
  in_kind: 'In-kind (equipment or supplies)',
};

// Asked of donors and funders only
const GIVING_RANGES = {
  under_1000: 'Under $1,000',
  '1000_4999': '$1,000 – $4,999',
  '5000_9999': '$5,000 – $9,999',
  '10000_24999': '$10,000 – $24,999',
  '25000_plus': '$25,000 or more',
};
const GIVING_TYPES = ['donor', 'funder'];

// "Organization and role" is required for everyone who isn't writing as an individual
const ORG_REQUIRED = ['funder', 'university', 'business'];

// Most donors are in the US, so US states come first, then countries SRCA hears from.
const US_STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware',
  'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky',
  'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana',
  'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio',
  'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah',
  'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'];
const COUNTRIES = ['Solomon Islands', 'Australia', 'New Zealand', 'Papua New Guinea', 'Fiji', 'Vanuatu', 'Canada',
  'United Kingdom', 'Japan', 'Philippines', 'Other country'];
const PLACES = new Set([...US_STATES.map((s) => `${s}, USA`), ...COUNTRIES]);

module.exports = { SUPPORT_TYPES, GIVING_RANGES, GIVING_TYPES, ORG_REQUIRED, US_STATES, COUNTRIES, PLACES };
