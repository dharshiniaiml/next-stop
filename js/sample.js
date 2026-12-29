// Example entries that show the app in use. The company names are real.
// Every date, package, cut-off and result is invented, and the app says so on screen.
import { newDrive, addDays } from './logic.js';
import { sectorOf } from './companies.js';

export const SAMPLE_VERSION = 2;

export function sampleDrives(today) {
  const at = Date.now();
  const tasks = (...list) => list.map(t => ({ id: crypto.randomUUID(), text: t.replace(/^x /, ''), done: t.startsWith('x ') }));
  const on = n => addDays(today, n);
  return [
    { company: 'Zoho', role: 'Software developer', location: 'Chennai', package: 8, minCgpa: 6.5, stage: 'technical', nextDate: on(1), nextStep: 'Advanced programming round', notes: 'Bring laptop and college ID.', tasks: tasks('x Finish array and string problems', 'Practise two system design questions', 'Print two copies of resume') },
    { company: 'Infosys', role: 'Systems engineer', location: 'Mysuru', package: 4, minCgpa: 6, maxBacklogs: 0, stage: 'test', nextDate: on(2), nextStep: 'Online test', tasks: tasks('Two aptitude mock tests', 'x Check webcam and internet') },
    { company: 'Freshworks', role: 'Graduate engineer', location: 'Chennai', package: 12, minCgpa: 8, maxBacklogs: 0, stage: 'applied', nextDate: on(5), nextStep: 'Pre-placement talk', tasks: tasks('Read about their products') },
    { company: 'Bosch', role: 'Data analyst', location: 'Coimbatore', package: 7, minCgpa: 7.5, maxBacklogs: 0, stage: 'hr', nextDate: on(5), nextStep: 'HR interview', tasks: tasks('Prepare answers on relocation', 'x Revise project summary') },
    { company: 'Amazon', role: 'Applied science intern', location: 'Bengaluru', package: 18, minCgpa: 8.5, maxBacklogs: 0, stage: 'saved', nextDate: on(6), nextStep: 'Registration closes' },
    { company: 'Deloitte', role: 'Analyst', location: 'Hyderabad', package: 7.5, minCgpa: 7, maxBacklogs: 0, stage: 'applied', nextDate: on(9), nextStep: 'Online test' },
    { company: 'Ashok Leyland', role: 'Graduate trainee', location: 'Hosur', package: 6, minCgpa: 7, maxBacklogs: 1, stage: 'applied', nextDate: on(13), nextStep: 'Group discussion' },
    { company: 'Razorpay', role: 'Machine learning engineer', location: 'Bengaluru', package: 15, minCgpa: 8, stage: 'saved', nextDate: on(16), nextStep: 'Coding round' },
    { company: 'Cognizant', role: 'Programmer analyst', location: 'Chennai', package: 4.5, minCgpa: 6, stage: 'technical', nextDate: on(-1), nextStep: 'Technical interview' },
    { company: 'TCS', role: 'Assistant engineer', location: 'Chennai', package: 3.5, minCgpa: 6, maxBacklogs: 1, stage: 'offer', reached: 'offer' },
    { company: 'Accenture', role: 'Associate engineer', location: 'Chennai', package: 4.5, minCgpa: 6.5, stage: 'closed', reached: 'test' },
    { company: 'Wipro', role: 'Project engineer', location: 'Bengaluru', package: 3.5, minCgpa: 6, stage: 'closed', reached: 'test' },
    { company: 'Capgemini', role: 'Analyst', location: 'Chennai', package: 4.25, minCgpa: 6, stage: 'closed', reached: 'technical' },
    { company: 'HCLTech', role: 'Graduate engineer', location: 'Madurai', package: 4.25, minCgpa: 6, stage: 'closed', reached: 'test' },
  ].map((d, i) => newDrive({ ...d, sector: sectorOf(d.company), sample: true, reached: d.reached ?? d.stage, order: at + i, history: [{ at, text: 'Added' }] }));
}
