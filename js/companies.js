// Companies that often hire from Indian campuses, used only to suggest names while typing.
// Being on this list does not mean a company is hiring now.
export const COMPANIES = {
  'IT services': ['TCS', 'Infosys', 'Wipro', 'Cognizant', 'HCLTech', 'Tech Mahindra', 'Accenture', 'Capgemini', 'Mphasis', 'Hexaware'],
  'Software products': ['Zoho', 'Freshworks', 'Microsoft', 'Google', 'Adobe', 'Oracle', 'SAP', 'Salesforce', 'Atlassian'],
  'Online commerce': ['Amazon', 'Flipkart', 'Meesho', 'Swiggy', 'Zomato'],
  'Finance and payments': ['Razorpay', 'PhonePe', 'PayPal', 'JPMorgan Chase', 'Goldman Sachs', 'HDFC Bank', 'ICICI Bank'],
  Consulting: ['Deloitte', 'EY', 'KPMG', 'PwC'],
  'Automobile': ['Ashok Leyland', 'TVS Motor', 'Hyundai', 'Royal Enfield', 'Mahindra', 'Tata Motors', 'Renault Nissan'],
  'Engineering': ['Bosch', 'Larsen & Toubro', 'Siemens', 'ABB', 'Schneider Electric', 'Caterpillar', 'Qualcomm', 'Intel', 'Texas Instruments'],
};
export const COMPANY_NAMES = Object.values(COMPANIES).flat().sort();
export const sectorOf = name => Object.keys(COMPANIES).find(s => COMPANIES[s].some(c => c.toLowerCase() === String(name).trim().toLowerCase())) ?? '';
