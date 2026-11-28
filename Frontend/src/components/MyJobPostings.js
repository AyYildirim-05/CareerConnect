import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchMyJobs, publishJob, deleteJob } from '../services/jobService';
import { fetchJobApplicants, updateApplicationStatus, fetchNotificationTemplates, closeJobPosting } from '../services/applicationService';
import NotificationTemplateModal from './NotificationTemplateModal';
import ApplicantReviewPanel from './ApplicantReviewPanel';


export default function MyJobPostings() {
  const [jobs, setJobs] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const [templates, setTemplates] = useState(null);
  const [modal, setModal] = useState(null); // { type: 'reject', jobId, applicant } | { type: 'close', job, activeCount }
  const [modalBusy, setModalBusy] = useState(false);


  // Applicants view state
  const [activeJobId, setActiveJobId] = useState(null);
  const [jobApplicants, setJobApplicants] = useState({});
  const [loadingApplicants, setLoadingApplicants] = useState(false);
  const [reviewingId, setReviewingId] = useState(null); // applicant whose resume/notes panel is open

  const { token } = useAuth();
  const location = useLocation();
  const reviewParams = new URLSearchParams(location.search);
  const reviewJobId = reviewParams.get('jobId');
  const reviewApplicationId = reviewParams.get('applicationId');
  const reviewRow = useRef(null);

  useEffect(() => {
    if (!reviewJobId || !reviewApplicationId) return;

    let cancelled = false;
    setActiveJobId(reviewJobId);
    setLoadingApplicants(true);
    setMessage('');
    fetchJobApplicants(token, reviewJobId)
      .then(({ applications = [] }) => {
        if (cancelled) return;
        setJobApplicants(prev => ({ ...prev, [reviewJobId]: applications }));
        if (!applications.some(app => app.id === reviewApplicationId)) {
          setMessage('This application is no longer available.');
        }
      })
      .catch(err => {
        if (!cancelled) setMessage(err.error || err.message || 'Failed to load this application.');
      })
      .finally(() => {
        if (!cancelled) setLoadingApplicants(false);
      });

    return () => { cancelled = true; };
  }, [token, reviewJobId, reviewApplicationId, location.key]);

  useEffect(() => {
    if (!loading && !loadingApplicants && reviewRow.current) {
      reviewRow.current.focus();
    }
  }, [loading, loadingApplicants, reviewApplicationId, location.key]);

  useEffect(() => {
    fetchNotificationTemplates(token).then(setTemplates).catch(() => setTemplates(null));
    async function loadJobs() {
      try {
        const res = await fetchMyJobs(token);
        setJobs(res.jobs);
      } catch (err) {
        setMessage(err.error || err.message || 'Failed to load your job postings.');
      } finally {
        setLoading(false);
      }
    }
    loadJobs();
  }, [token]);

  const handlePublish = async (id) => {
    setMessage('');
    try {
      const res = await publishJob(id, token);
      setJobs(jobs.map((job) => (job.id === id ? res.job : job)));
      setMessage(res.message);
    } catch (err) {
      setMessage(err.error || err.message || 'Failed to publish job posting.');
    }
  };

  const handleDelete = async (job) => {
    if (!window.confirm(`Delete "${job.title}"? This cannot be undone.`)) return;

    setMessage('');
    try {
      const res = await deleteJob(job.id, token);
      setJobs(jobs.filter((j) => j.id !== job.id));
      setMessage(res.message);
    } catch (err) {
      setMessage(err.error || err.message || 'Failed to delete job posting.');
    }
  };

  const toggleApplicants = async (jobId) => {
    if (activeJobId === jobId) {
      setActiveJobId(null);
      return;
    }

    setActiveJobId(jobId);
    if (!jobApplicants[jobId]) {
      setLoadingApplicants(true);
      try {
        const res = await fetchJobApplicants(token, jobId);
        setJobApplicants((prev) => ({ ...prev, [jobId]: res.applications || [] }));
      } catch (err) {
        alert(err.message || 'Failed to fetch applicants.');
      } finally {
        setLoadingApplicants(false);
      }
    }
  };

  const ACTIVE = ['Applied', 'Interview'];

const handleStatusChange = async (jobId, applicationId, newStatus, notification) => {
  try {
    await updateApplicationStatus(token, applicationId, newStatus, notification);
    setJobApplicants((prev) => ({
      ...prev,
      [jobId]: (prev[jobId] || []).map((app) => (app.id === applicationId ? { ...app, status: newStatus } : app))
    }));
  } catch (err) {
    alert(`Failed to update status: ${err.message}`);
  }
};

// Rejected opens the template modal; every other status applies immediately
const onStatusSelect = (jobId, applicant, newStatus) => {
  if (newStatus === 'Rejected' && applicant.status !== 'Rejected') {
    setModal({ type: 'reject', jobId, applicant});
  } else {
    //console.log('handleStatusChange args:', { jobId, applicant, newStatus });
    handleStatusChange(jobId, applicant.id, newStatus);
  }
};

const openCloseModal = async (job) => {
  let list = jobApplicants[job.id];
  if (!list) {
    try {
      const res = await fetchJobApplicants(token, job.id);
      list = res.applications || [];
      setJobApplicants((prev) => ({ ...prev, [job.id]: list }));
    } catch (err) {
      alert(err.message || 'Failed to fetch applicants.');
      return;
    }
  }
  setModal({ type: 'close', job, activeCount: list.filter((a) => ACTIVE.includes(a.status)).length });
};

const confirmReject = async (opts) => {
  setModalBusy(true);
  await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected', {
    send: true, subject: opts.subject, message: opts.message, sendEmail: opts.sendEmail
  });
  setModalBusy(false);
  setModal(null);
};

const skipReject = async () => {
  setModalBusy(true);
  await handleStatusChange(modal.jobId, modal.applicant.id, 'Rejected');
  setModalBusy(false);
  setModal(null);
};

const submitClose = async (options) => {
  const { job } = modal;
  setModalBusy(true);
  try {
    const res = await closeJobPosting(token, job.id, options);
    setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)));
    setJobApplicants((prev) => { const next = { ...prev }; delete next[job.id]; return next; }); // reload fresh statuses
    setActiveJobId(null);
    setMessage(res.message);
    setModal(null);
  } catch (err) {
    setMessage(err.message || 'Failed to close job posting.');
  } finally {
    setModalBusy(false);
  }
};

  if (loading) return <p>Loading your job postings...</p>;

  return (
    <div>
      <h2>My Job Postings</h2>
      <Link to="/recruiter/jobs/new">+ Create Job Posting</Link>

      {message && <p>{message}</p>}

      {jobs.length === 0 ? (
        <p>You haven't created any job postings yet.</p>
      ) : (
        <table border="1" cellPadding="6" style={{ marginTop: '1rem', borderCollapse: 'collapse', width: '100%' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left' }}>
              <th>Title</th>
              <th>Department</th>
              <th>Location</th>
              <th>Type</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <React.Fragment key={job.id}>
                <tr>
                  <td>{job.title}</td>
                  <td>{job.department}</td>
                  <td>{job.location}</td>
                  <td>{job.jobType} · {job.workMode}</td>
                  <td>{job.status === 'published' ? 'Published' : job.status === 'closed' ? 'Closed' : 'Draft'}</td>
<td>
  <Link to={`/recruiter/jobs/${job.id}/edit`}>Edit</Link>
  {job.status !== 'published' && (
    <>{' '}<button type="button" onClick={() => handlePublish(job.id)}>
      {job.status === 'closed' ? 'Reopen' : 'Publish'}
    </button></>
  )}
  {job.status === 'published' && (
    <>{' '}<button type="button" onClick={() => openCloseModal(job)}>Close Position</button></>
  )}
  {' '}
  <button type="button" onClick={() => handleDelete(job)}>Delete</button>
  {(job.status === 'published' || job.status === 'closed') && (
    <>{' '}<button type="button" onClick={() => toggleApplicants(job.id)}>
      {activeJobId === job.id ? 'Hide Applicants' : 'View Applicants'}
    </button></>
  )}
</td>
                </tr>

                {/* Applicants table and status dropdown */}
                {activeJobId === job.id && (
                  <tr>
                    <td colSpan="6" style={{ backgroundColor: '#f8fafc', padding: '1rem' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0' }}>Applicants for {job.title}</h4>
                      {loadingApplicants ? (
                        <p>Loading applicants...</p>
                      ) : !jobApplicants[job.id] || jobApplicants[job.id].length === 0 ? (
                        <p style={{ color: '#64748b', margin: 0 }}>No applications submitted for this job yet.</p>
                      ) : (
                        <table border="1" cellPadding="6" style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: '#fff' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#edf2f7', textAlign: 'left' }}>
                              <th>Candidate Name</th>
                              <th>Email</th>
                              <th>Date Applied</th>
                              <th>Resume</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {jobApplicants[job.id].map((applicant) => (
                              <React.Fragment key={applicant.id}>
                              <tr
                                ref={job.id === reviewJobId && applicant.id === reviewApplicationId ? reviewRow : null}
                                tabIndex={job.id === reviewJobId && applicant.id === reviewApplicationId ? -1 : undefined}
                              >
                                <td><strong>{applicant.applicantName || 'Applicant'}</strong></td>
                                <td>{applicant.applicantEmail || 'N/A'}</td>
                                <td>{applicant.created_at ? new Date(applicant.created_at).toLocaleDateString() : 'Recent'}</td>
                                <td>
                                  <button type="button" onClick={() => setReviewingId(reviewingId === applicant.id ? null : applicant.id)}>
                                    {reviewingId === applicant.id ? 'Close Review' : 'Review Applicant & Notes'}
                                  </button>
                                </td>
                                <td>
                                  <select
                                    value={applicant.status}
                                    //onChange={(e) => onStatusSelect(job.id, applicant.id, e.target.value)}
                                    onChange={(e) => onStatusSelect(job.id, applicant, e.target.value)}
                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '4px' }}
                                  >
                                    <option value="Applied">Applied</option>
                                    <option value="Interview">Interview</option>
                                    <option value="Offered">Offered</option>
                                    <option value="Rejected">Rejected</option>
                                  </select>
                                </td>
                              </tr>
                              {reviewingId === applicant.id && (
                                <tr>
                                  <td colSpan="5">
                                    <ApplicantReviewPanel token={token} applicant={applicant} />
                                  </td>
                                </tr>
                              )}
                              </React.Fragment>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      )}
      <NotificationTemplateModal
  isOpen={Boolean(modal)}
  mode={modal?.type}
  busy={modalBusy}
  template={modal?.type === 'close' ? templates?.positionFilled : templates?.rejected}
  jobTitle={modal?.type === 'close' ? modal.job.title : jobs.find((j) => j.id === modal?.jobId)?.title}
  companyName={modal?.type === 'close' ? modal.job.companyName : jobs.find((j) => j.id === modal?.jobId)?.companyName}
  candidateName={modal?.type === 'reject' ? modal.applicant.applicantName : undefined}
  recipientCount={modal?.type === 'close' ? modal.activeCount : 1}
  onCancel={() => !modalBusy && setModal(null)}
  onSkip={modal?.type === 'close' ? () => submitClose({ notify: false }) : skipReject}
  onConfirm={(o) =>
    modal?.type === 'close'
      ? submitClose({ notify: true, markRejected: o.markRejected, subject: o.subject, message: o.message, sendEmail: o.sendEmail })
      : confirmReject(o)
  }
/>
    </div>
    
  );
}
