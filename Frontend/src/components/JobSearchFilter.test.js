import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import JobSearchFilter from './JobSearchFilter';

global.IS_REACT_ACT_ENVIRONMENT = true;

describe('JobSearchFilter', () => {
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

  test('disables Clear Filters when no filters are active and displays result count', () => {
    act(() => {
      root.render(
        <JobSearchFilter
          keyword=""
          onKeywordChange={jest.fn()}
          location=""
          onLocationChange={jest.fn()}
          jobType=""
          onJobTypeChange={jest.fn()}
          workMode=""
          onWorkModeChange={jest.fn()}
          availableLocations={['Montreal, QC', 'Toronto, ON']}
          onReset={jest.fn()}
          totalResults={5}
        />
      );
    });

    expect(container.textContent).toContain('Showing 5 job opportunities');
    const clearBtn = container.querySelector('#clear-filters-btn');
    expect(clearBtn.disabled).toBe(true);
  });

  test('shows active filter pills and calls onReset when Clear Filters is clicked', () => {
    const onReset = jest.fn();
    const onKeywordChange = jest.fn();

    act(() => {
      root.render(
        <JobSearchFilter
          keyword="React"
          onKeywordChange={onKeywordChange}
          location="Montreal, QC"
          onLocationChange={jest.fn()}
          category="Engineering"
          onCategoryChange={jest.fn()}
          jobType="Full-time"
          onJobTypeChange={jest.fn()}
          workMode="Remote"
          onWorkModeChange={jest.fn()}
          availableLocations={['Montreal, QC']}
          availableCategories={['Engineering', 'Product']}
          onReset={onReset}
          totalResults={1}
        />
      );
    });

    expect(container.textContent).toContain('Showing 1 job opportunity');
    expect(container.textContent).toContain('Location: Montreal, QC');
    expect(container.textContent).toContain('Category: Engineering');
    expect(container.textContent).toContain('Type: Full-time');
    expect(container.textContent).toContain('Mode: Remote');

    const clearBtn = container.querySelector('#clear-filters-btn');
    expect(clearBtn.disabled).toBe(false);

    act(() => {
      clearBtn.click();
    });
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
