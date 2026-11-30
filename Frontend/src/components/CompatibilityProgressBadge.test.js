import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CompatibilityProgressBadge from './CompatibilityProgressBadge';
import SkillGapAnalysisPanel from './SkillGapAnalysisPanel';

global.IS_REACT_ACT_ENVIRONMENT = true;

describe('CompatibilityProgressBadge and SkillGapAnalysisPanel', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('renders loading state and hides when score is invalid', () => {
    act(() => {
      root.render(<CompatibilityProgressBadge loading />);
    });
    expect(container.textContent).toContain('Calculating AI Match...');

    act(() => {
      root.render(<CompatibilityProgressBadge score={undefined} />);
    });
    expect(container.innerHTML).toBe('');
  });

  test('clamps scores to 0-100, displays match tier labels, and toggles details', () => {
    const onToggle = jest.fn();

    act(() => {
      root.render(
        <CompatibilityProgressBadge
          score={125}
          expanded={false}
          onToggleDetails={onToggle}
        />
      );
    });
    expect(container.textContent).toContain('AI Match: 100%');
    expect(container.textContent).toContain('Strong Match');
    expect(container.textContent).toContain('View Gap Analysis');

    act(() => {
      container.querySelector('button').click();
    });
    expect(onToggle).toHaveBeenCalledTimes(1);

    act(() => {
      root.render(
        <CompatibilityProgressBadge
          score={60}
          expanded
          onToggleDetails={onToggle}
        />
      );
    });
    expect(container.textContent).toContain('Moderate Match');
    expect(container.textContent).toContain('Hide Gap Analysis');

    act(() => {
      root.render(<CompatibilityProgressBadge score={-10} />);
    });
    expect(container.textContent).toContain('AI Match: 0%');
    expect(container.textContent).toContain('Skill Gaps');
  });

  test('SkillGapAnalysisPanel caps summary bullets at 3 and displays matched and missing skills', () => {
    act(() => {
      root.render(
        <SkillGapAnalysisPanel
          summaryBullets={['Bullet 1', 'Bullet 2', 'Bullet 3', 'Bullet 4']}
          matchedSkills={['React', 'Node.js']}
          missingSkills={['Docker']}
        />
      );
    });

    const listItems = container.querySelectorAll('li');
    expect(listItems.length).toBe(3);
    expect(container.textContent).toContain('Matched Skills (2)');
    expect(container.textContent).toContain('React');
    expect(container.textContent).toContain('Skill Gaps (1)');
    expect(container.textContent).toContain('Docker');
  });
});
