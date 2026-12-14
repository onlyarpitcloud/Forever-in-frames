import { Routes, Route, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Experience from './pages/Experience'
import Login from './pages/Login'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/experience/preview" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/experience/:token" element={<Experience />} />
      <Route path="*" element={<Navigate to="/experience/preview" replace />} />
    </Routes>
  )
}
