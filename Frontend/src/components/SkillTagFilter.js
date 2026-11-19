import React, { useState } from 'react';

export default function SkillTagFilter({ selectedSkills = [], onChange }) {
  const [inputVal, setInputVal] = useState('');

  const addSkill = (skill) => {
    const trimmed = skill.trim();
    if (!trimmed) return;
    if (!selectedSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      onChange([...selectedSkills, trimmed]);
    }
    setInputVal('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill(inputVal);
    }
  };

  const removeSkill = (skillToRemove) => {
    onChange(selectedSkills.filter((s) => s !== skillToRemove));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
      <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
        Filter by Skills
      </label>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.35rem 0.5rem',
          border: '1px solid #cbd5e1',
          borderRadius: '6px',
          backgroundColor: '#fff',
          minHeight: '38px'
        }}
      >
        {selectedSkills.map((skill) => (
          <span
            key={skill}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              backgroundColor: '#e0f2fe',
              color: '#0369a1',
              padding: '0.2rem 0.5rem',
              borderRadius: '9999px',
              fontSize: '0.85rem',
              fontWeight: 500
            }}
          >
            {skill}
            <button
              type="button"
              onClick={() => removeSkill(skill)}
              style={{
                marginLeft: '0.35rem',
                border: 'none',
                background: 'transparent',
                color: '#0369a1',
                cursor: 'pointer',
                fontWeight: 'bold',
                padding: '0 2px'
              }}
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          placeholder={selectedSkills.length === 0 ? "Type skill and press Enter or comma..." : "Add skill..."}
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          style={{
            border: 'none',
            outline: 'none',
            flex: 1,
            minWidth: '130px',
            fontSize: '0.875rem'
          }}
        />
      </div>
    </div>
  );
}
