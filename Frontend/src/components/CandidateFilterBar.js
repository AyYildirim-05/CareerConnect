import React from 'react';
import SkillTagFilter from './SkillTagFilter';

export default function CandidateFilterBar({
  filters,
  onFilterChange,
  onReset
}) {
  const handleChange = (field, value) => {
    onFilterChange({
      ...filters,
      [field]: value
    });
  };

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        padding: '1rem',
        marginBottom: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem'
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.75rem',
          alignItems: 'end'
        }}
      >
        {/* Keyword Search */}
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
            Search Keyword
          </label>
          <input
            type="text"
            placeholder="Name, title, bio, notes..."
            value={filters.keyword || ''}
            onChange={(e) => handleChange('keyword', e.target.value)}
            style={{
              width: '100%',
              padding: '0.45rem 0.6rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              fontSize: '0.875rem',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Location Filter */}
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
            Location
          </label>
          <input
            type="text"
            placeholder="City, state, remote..."
            value={filters.location || ''}
            onChange={(e) => handleChange('location', e.target.value)}
            style={{
              width: '100%',
              padding: '0.45rem 0.6rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              fontSize: '0.875rem',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Minimum Experience */}
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
            Min Experience (Years)
          </label>
          <select
            value={filters.experience !== undefined ? filters.experience : ''}
            onChange={(e) => handleChange('experience', e.target.value)}
            style={{
              width: '100%',
              padding: '0.45rem 0.6rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              fontSize: '0.875rem',
              backgroundColor: '#fff',
              boxSizing: 'border-box'
            }}
          >
            <option value="">Any Experience</option>
            <option value="1">1+ Years</option>
            <option value="2">2+ Years</option>
            <option value="3">3+ Years</option>
            <option value="5">5+ Years</option>
            <option value="8">8+ Years</option>
          </select>
        </div>

        {/* Sort By */}
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
            Sort By
          </label>
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <select
              value={filters.sortBy || 'date'}
              onChange={(e) => handleChange('sortBy', e.target.value)}
              style={{
                flex: 1,
                padding: '0.45rem 0.6rem',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                fontSize: '0.875rem',
                backgroundColor: '#fff'
              }}
            >
              <option value="date">Date Applied</option>
              <option value="name">Candidate Name</option>
              <option value="experience">Years of Experience</option>
            </select>
            <button
              type="button"
              onClick={() => handleChange('order', filters.order === 'asc' ? 'desc' : 'asc')}
              title={`Sorting ${filters.order === 'asc' ? 'Ascending' : 'Descending'}`}
              style={{
                padding: '0.45rem 0.75rem',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                backgroundColor: '#f1f5f9',
                cursor: 'pointer',
                fontSize: '0.875rem'
              }}
            >
              {filters.order === 'asc' ? '↑ Asc' : '↓ Desc'}
            </button>
          </div>
        </div>
      </div>

      {/* Multi-tag skill filter component (Task 15.3) */}
      <SkillTagFilter
        selectedSkills={filters.skills || []}
        onChange={(newSkills) => handleChange('skills', newSkills)}
      />

      {/* Reset button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.25rem' }}>
        <button
          type="button"
          onClick={onReset}
          style={{
            background: 'none',
            border: 'none',
            color: '#64748b',
            cursor: 'pointer',
            fontSize: '0.85rem',
            textDecoration: 'underline',
            padding: '0.25rem 0.5rem'
          }}
        >
          Reset Filters
        </button>
      </div>
    </div>
  );
}
