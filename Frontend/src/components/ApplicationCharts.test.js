import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ApplicationCharts from './ApplicationCharts';

global.IS_REACT_ACT_ENVIRONMENT = true;

describe('ApplicationCharts', () => {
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

  test('renders empty states when there are no applications or timeline entries', () => {
    act(() => {
      root.render(
        <ApplicationCharts
          statusCounts={{
            Applied: 0,
            'Under Review': 0,
            Interview: 0,
            Offered: 0,
            Rejected: 0
          }}
          monthlyActivity={[]}
        />
      );
    });

    expect(container.textContent).toContain(
      'No applications in selected date range.'
    );
    expect(container.textContent).toContain(
      'No timeline activity for this period.'
    );
  });

  test('renders 5-stage status breakdown percentages and monthly timeline bars', () => {
    act(() => {
      root.render(
        <ApplicationCharts
          statusCounts={{
            Applied: 2,
            'Under Review': 1,
            Interview: 1,
            Offered: 1,
            Rejected: 0
          }}
          monthlyActivity={[
            {
              month: '2026-10',
              total: 3,
              Applied: 1,
              'Under Review': 1,
              Interview: 1,
              Offered: 0,
              Rejected: 0
            },
            {
              month: '2026-11',
              total: 2,
              Applied: 1,
              'Under Review': 0,
              Interview: 0,
              Offered: 1,
              Rejected: 0
            }
          ]}
        />
      );
    });

    expect(container.textContent).toContain('Applied');
    expect(container.textContent).toContain('Under Review');
    expect(container.textContent).toContain('Interview');
    expect(container.textContent).toContain('Offered');
    expect(container.textContent).toContain('40.0%');
    expect(container.textContent).toContain('20.0%');
    expect(container.textContent).toMatch(/Oct\s+[’']?26/);
    expect(container.textContent).toMatch(/Nov\s+[’']?26/);
  });
});
