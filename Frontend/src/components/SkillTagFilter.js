import React, { useState } from 'react';

export default function SkillTagFilter({ selectedSkills = [], onChange }) {
  const [inputVal, setInputVal] = useState('');

  const addSkill = () => {
    const trimmed = inputVal.trim();
    if (!trimmed) return;
    if (!selectedSkills.includes(trimmed)) {
      onChange([...selectedSkills, trimmed]);
    }
    setInputVal('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill();
    }
  };

  const removeSkill = (skill) => {
    onChange(selectedSkills.filter((s) => s !== skill));
  };

  return (
    <div style={{ marginTop: '0.5rem', marginBottom: '0.5rem' }}>
      <label>Skills: </label>
      <input
        type="text"
        placeholder="Type skill and press enter"
        value={inputVal}
        onChange={(e) => setInputVal(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button type="button" onClick={addSkill} style={{ marginLeft: '0.25rem' }}>
        Add
      </button>

      {selectedSkills.length > 0 && (
        <div style={{ marginTop: '0.25rem' }}>
          {selectedSkills.map((skill) => (
            <span
              key={skill}
              style={{
                display: 'inline-block',
                background: '#eee',
                border: '1px solid #ccc',
                padding: '0 4px',
                marginRight: '4px',
                fontSize: '0.85rem'
              }}
            >
              {skill}{' '}
              <button
                type="button"
                onClick={() => removeSkill(skill)}
                style={{ cursor: 'pointer', border: 'none', background: 'transparent' }}
              >
                x
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
