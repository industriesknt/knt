import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/auth'
import { ThemeProvider } from './state/theme'
import { TabBar } from './components/TabBar'
import { QuickAdd } from './components/QuickAdd'
import { Loading } from './components/ui'
import { SignIn } from './screens/SignIn'
import { Home } from './screens/Home'
import { FinanceOverview } from './screens/FinanceOverview'
import { Accounts } from './screens/Accounts'
import { Transactions } from './screens/Transactions'
import { Reimbursements } from './screens/Reimbursements'
import { Receipts } from './screens/Receipts'
import { ReceiptTax } from './screens/ReceiptTax'
import { Recurring } from './screens/Recurring'
import { Savings } from './screens/Savings'
import { Approvals } from './screens/Approvals'
import { Rent } from './screens/Rent'
import { RentTable } from './screens/RentTable'
import { RentPeople } from './screens/RentPeople'
import { RentPerson } from './screens/RentPerson'
import { Members } from './screens/Members'
import { Contacts } from './screens/Contacts'
import { MemberDetail } from './screens/MemberDetail'
import { Permissions } from './screens/Permissions'
import { Audit } from './screens/Audit'
import { Bays } from './screens/Bays'
import { Vehicles } from './screens/Vehicles'
import { VehicleDetail } from './screens/VehicleDetail'
import { Storage } from './screens/Storage'
import { Projects } from './screens/Projects'
import { ProjectDetail } from './screens/ProjectDetail'
import { Equipment } from './screens/Equipment'
import { Parts } from './screens/Parts'
import { Bookings } from './screens/Bookings'
import { Products } from './screens/Products'
import { ProductDetail } from './screens/ProductDetail'
import { Ideas } from './screens/Ideas'
import { Orders } from './screens/Orders'
import { Preorders } from './screens/Preorders'
import { MerchFinancials } from './screens/MerchFinancials'
import { Collections } from './screens/Collections'
import { Suppliers } from './screens/Suppliers'
import { Artwork } from './screens/Artwork'
import { Tasks } from './screens/Tasks'
import { Content } from './screens/Content'
import { Events } from './screens/Events'
import { Documents } from './screens/Documents'
import { Planning } from './screens/Planning'
import { Reports } from './screens/Reports'
import { ReportPrint } from './screens/ReportPrint'
import { Import } from './screens/Import'
import { Settings } from './screens/Settings'
import { Finance } from './screens/Finance'
import { Workshop } from './screens/Workshop'
import { Merch } from './screens/Merch'
import { More } from './screens/More'

function Shell() {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <div className="app">
        <div className="screen">
          <Loading />
        </div>
      </div>
    )
  }

  if (!session) return <SignIn />

  return (
    <div className="app">
      <Routes>
        <Route path="/home" element={<Home />} />
        <Route path="/finance" element={<Finance />} />
        <Route path="/finance/overview" element={<FinanceOverview />} />
        <Route path="/finance/accounts" element={<Accounts />} />
        <Route path="/finance/transactions" element={<Transactions />} />
        <Route path="/finance/expenses" element={<Transactions kind="expense" />} />
        <Route path="/finance/reimbursements" element={<Reimbursements />} />
        <Route path="/finance/receipts" element={<Receipts />} />
        <Route path="/finance/receipts/tax" element={<ReceiptTax />} />
        <Route path="/finance/recurring" element={<Recurring />} />
        <Route path="/finance/savings" element={<Savings />} />
        <Route path="/finance/approvals" element={<Approvals />} />
        <Route path="/finance/rent" element={<Rent />} />
        <Route path="/finance/rent/table" element={<RentTable />} />
        <Route path="/finance/rent/people" element={<RentPeople />} />
        <Route path="/finance/rent/person/:id" element={<RentPerson />} />
        <Route path="/more/contacts" element={<Contacts />} />
        <Route path="/more/contacts/:id" element={<Contacts />} />
        <Route path="/more/members" element={<Members />} />
        <Route path="/more/members/:id" element={<MemberDetail />} />
        <Route path="/more/permissions" element={<Permissions />} />
        <Route path="/more/audit" element={<Audit />} />
        <Route path="/workshop/bays" element={<Bays />} />
        <Route path="/workshop/vehicles" element={<Vehicles />} />
        <Route path="/workshop/vehicles/:id" element={<VehicleDetail />} />
        <Route path="/workshop/storage" element={<Storage />} />
        <Route path="/workshop/projects" element={<Projects />} />
        <Route path="/workshop/projects/:id" element={<ProjectDetail />} />
        <Route path="/workshop/equipment" element={<Equipment />} />
        <Route path="/workshop/parts" element={<Parts />} />
        <Route path="/workshop/bookings" element={<Bookings />} />
        <Route path="/merch/products" element={<Products />} />
        <Route path="/merch/products/:id" element={<ProductDetail />} />
        <Route path="/merch/ideas" element={<Ideas />} />
        <Route path="/merch/orders" element={<Orders />} />
        <Route path="/merch/preorders" element={<Preorders />} />
        <Route path="/merch/financials" element={<MerchFinancials />} />
        <Route path="/merch/collections" element={<Collections />} />
        <Route path="/merch/suppliers" element={<Suppliers />} />
        <Route path="/merch/artwork" element={<Artwork />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/content" element={<Content />} />
        <Route path="/events" element={<Events />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/planning" element={<Planning />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/reports/print" element={<ReportPrint />} />
        <Route path="/reports/import" element={<Import />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/workshop" element={<Workshop />} />
        <Route path="/merch" element={<Merch />} />
        <Route path="/more" element={<More />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
      <QuickAdd />
      <TabBar />
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HashRouter>
          <Shell />
        </HashRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
