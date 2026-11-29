import React from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate
} from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';

import Navbar from './components/Navbar';
import Login from './components/Login';
import Register from './components/Register';
import Dashboard from './components/Dashboard';
import ProtectedRoute from './components/ProtectedRoute';
import JobListings from './components/JobListings';
import MyJobPostings from './components/MyJobPostings';
import JobPostingForm from './components/JobPostingForm';
import Companies from './components/Companies';
import CompanyPage from './components/CompanyPage';
import CompanyForm from './components/CompanyForm';
import SavedJobs from './components/SavedJobs';
import Messages from './components/Messages';
import CoverLetterGenerator from './components/CoverLetterGenerator';

import Profile from './pages/Profile';
import ResumeManagement from './pages/ResumeManagement';
import ApplicationAnalytics from './pages/ApplicationAnalytics';
import ApplicationTracking from './pages/ApplicationTracking';

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Navbar />

        <main>
          <Routes>

            {/* Authentication */}

            <Route
              path="/login"
              element={<Login />}
            />

            <Route
              path="/register"
              element={<Register />}
            />

            {/* Dashboard */}

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />

            {/* Job Listings */}

            <Route
              path="/jobs"
              element={
                <ProtectedRoute>
                  <JobListings />
                </ProtectedRoute>
              }
            />

            {/* Application Analytics */}

            <Route
              path="/application-analytics"
              element={
                <ProtectedRoute allowedRoles={['Job Seeker']}>
                  <ApplicationAnalytics />
                </ProtectedRoute>
              }
            />

            {/* Application Status Tracking */}

            <Route
              path="/application-tracking"
              element={
                <ProtectedRoute allowedRoles={['Job Seeker']}>
                  <ApplicationTracking />
                </ProtectedRoute>
              }
            />

            {/* Cover Letter Generator */}

            <Route
              path="/cover-letter"
              element={
                <ProtectedRoute allowedRoles={['Job Seeker']}>
                  <CoverLetterGenerator />
                </ProtectedRoute>
              }
            />

            {/* Saved Jobs */}

            <Route
              path="/saved-jobs"
              element={
                <ProtectedRoute>
                  <SavedJobs />
                </ProtectedRoute>
              }
            />

            {/* Companies */}

            <Route
              path="/companies"
              element={
                <ProtectedRoute>
                  <Companies />
                </ProtectedRoute>
              }
            />

            <Route
              path="/companies/:id"
              element={
                <ProtectedRoute>
                  <CompanyPage />
                </ProtectedRoute>
              }
            />

            {/* Recruiter Company Management */}

            <Route
              path="/recruiter/company"
              element={
                <ProtectedRoute
                  allowedRoles={['Recruiter']}
                  allowWithoutCompany
                >
                  <CompanyForm />
                </ProtectedRoute>
              }
            />

            {/* Recruiter Job Management */}

            <Route
              path="/recruiter/jobs"
              element={
                <ProtectedRoute allowedRoles={['Recruiter']}>
                  <MyJobPostings />
                </ProtectedRoute>
              }
            />

            <Route
              path="/recruiter/jobs/new"
              element={
                <ProtectedRoute allowedRoles={['Recruiter']}>
                  <JobPostingForm />
                </ProtectedRoute>
              }
            />

            <Route
              path="/recruiter/jobs/:id/edit"
              element={
                <ProtectedRoute allowedRoles={['Recruiter']}>
                  <JobPostingForm />
                </ProtectedRoute>
              }
            />

            {/* Resume Management */}

            <Route
              path="/resume-management"
              element={
                <ProtectedRoute allowedRoles={['Job Seeker']}>
                  <ResumeManagement />
                </ProtectedRoute>
              }
            />

            {/* Messages */}

            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <Messages />
                </ProtectedRoute>
              }
            />

            {/* User Profile */}

            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['Job Seeker']}>
                  <Profile />
                </ProtectedRoute>
              }
            />

            {/* Default Route */}

            <Route
              path="*"
              element={<Navigate to="/dashboard" replace />}
            />

          </Routes>
        </main>
      </Router>
    </AuthProvider>
  );
}