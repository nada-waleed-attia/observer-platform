// EDIT BY NADA: Use the existing administrator-only API; the backend remains the authority for every user change.
import AdminUsersWorkspace from "@/features/admin-users/AdminUsersWorkspace";
export const metadata={title:"Admin users"};
export default function AdminUsersPage() {
 return <AdminUsersWorkspace/>;
}
