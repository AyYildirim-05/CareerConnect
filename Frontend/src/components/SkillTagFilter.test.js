import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SkillTagFilter from './SkillTagFilter';

global.IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  ).set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('SkillTagFilter', () => {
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

  test('adds a trimmed skill when clicking Add and avoids duplicates', () => {
    const onChange = jest.fn();

    act(() => {
      root.render(
        <SkillTagFilter selectedSkills={['React']} onChange={onChange} />
      );
    });

    const input = container.querySelector('input');
    const addButton = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent === 'Add'
    );

    // Duplicate should not trigger onChange
    act(() => {
      setInputValue(input, 'React');
    });
    act(() => {
      addButton.click();
    });
    expect(onChange).not.toHaveBeenCalled();

    // New skill triggers onChange with trimmed value
    act(() => {
      setInputValue(input, '  Node.js  ');
    });
    act(() => {
      addButton.click();
    });
    expect(onChange).toHaveBeenCalledWith(['React', 'Node.js']);
  });

  test('removes a selected skill when clicking its remove button', () => {
    const onChange = jest.fn();

    act(() => {
      root.render(
        <SkillTagFilter
          selectedSkills={['React', 'Python']}
          onChange={onChange}
        />
      );
    });

    const removeButtons = Array.from(container.querySelectorAll('button')).filter(
      (btn) => btn.textContent === 'x'
    );
    expect(removeButtons).toHaveLength(2);

    act(() => {
      removeButtons[0].click();
    });
    expect(onChange).toHaveBeenCalledWith(['Python']);
  });
});
