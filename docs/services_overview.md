# Services Supabase

## Client
- `src/lib/supabaseClient.js`

## Services
- `src/services/auth.service.js`
  - `signInWithPassword`
  - `signOut`
  - `getSession`
  - `onAuthStateChange`
- `src/services/students.service.js`
  - CRUD + pagination + recherche
  - `countStudents`
  - `getStudentFinancialSummary`
- `src/services/trainings.service.js`
  - CRUD + pagination + recherche
  - `countTrainings`
- `src/services/payments.service.js`
  - CRUD + filtres
  - `getTotalRevenue`
  - `getPaymentsByStudent`
  - `getRecentPayments`
- `src/services/grades.service.js`
  - CRUD + filtres
  - `getGradesByStudent`
  - `getStudentAverage`
  - `getGlobalAverage`
  - `getRecentGrades`
- `src/services/dashboard.service.js`
  - `getDashboardSummary`
  - `getStudentOverview`

## Export central
- `src/services/index.js`

Exemple d'import:

```js
import { studentsService, dashboardService } from './services'

const students = await studentsService.listStudents({ search: 'sarah' })
const dashboard = await dashboardService.getDashboardSummary()
```
