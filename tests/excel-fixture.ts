import type { Ledger } from '../src/ledger.ts'
export const fixture: Ledger = {
  currency: 'CHF', revision: 0,
  categories: [
    { id: 'income', name: 'Salary', kind: 'income', archived: false },
    { id: 'expense', name: 'Housing', kind: 'spending', archived: false },
  ],
  entries: [
    { id: '1', date: '2027-01-25', kind: 'income', amountMinor: 400000, categoryId: 'income', description: 'Salary', note: '', createdAt: '', updatedAt: '' },
    { id: '2', date: '2027-01-26', kind: 'expense', amountMinor: 125075, categoryId: 'expense', description: '=HYPERLINK("https://example.invalid")', note: 'A & B <test>', createdAt: '', updatedAt: '', occurrenceKey: 'rent:2027-01' },
    { id: '3', date: '2027-02-01', kind: 'refund', amountMinor: 2575, categoryId: 'expense', description: 'Refund', note: '', createdAt: '', updatedAt: '' },
  ],
  schedules: [{ id: 'rent', name: 'Rent', kind: 'expense', categoryId: 'expense', amountMinor: 125075, firstDate: '2027-01-26', frequency: 'monthly', lastMonth: null, paymentDay: 31 }],
  limits: [{ id: 'cap', categoryId: 'expense', month: '2027-01', scope: 'monthly', amountMinor: 150000 }],
}
