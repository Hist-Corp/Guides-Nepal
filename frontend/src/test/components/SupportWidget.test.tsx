import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, act } from '../../test/utils';
import SupportWidget from '../../components/common/SupportWidget';
import { useUIStore } from '../../store/uiStore';

describe('SupportWidget', () => {
  beforeEach(() => {
    useUIStore.setState({ isBookingSheetOpen: false });
  });

  it('shows the floating support button when no booking sheet is open', () => {
    render(<SupportWidget />);
    expect(screen.getByRole('button', { name: 'Open customer support' })).toBeInTheDocument();
  });

  it('renders nothing while the mobile booking sheet is open', () => {
    useUIStore.setState({ isBookingSheetOpen: true });
    render(<SupportWidget />);
    expect(screen.queryByRole('button', { name: 'Open customer support' })).toBeNull();
  });

  it('hides when the sheet opens and reappears when it closes', () => {
    const { rerender } = render(<SupportWidget />);
    expect(screen.getByRole('button', { name: 'Open customer support' })).toBeInTheDocument();

    act(() => {
      useUIStore.setState({ isBookingSheetOpen: true });
    });
    rerender(<SupportWidget />);
    expect(screen.queryByRole('button', { name: 'Open customer support' })).toBeNull();

    act(() => {
      useUIStore.setState({ isBookingSheetOpen: false });
    });
    rerender(<SupportWidget />);
    expect(screen.getByRole('button', { name: 'Open customer support' })).toBeInTheDocument();
  });

  it('collapses an open support panel when the booking sheet opens', () => {
    render(<SupportWidget />);
    // Simulate opening the panel by clicking the button
    fireEvent.click(screen.getByRole('button', { name: 'Open customer support' }));

    // Now simulate booking sheet opening
    act(() => {
      useUIStore.setState({ isBookingSheetOpen: true });
    });
    expect(screen.queryByRole('button', { name: 'Open customer support' })).toBeNull();
  });
});
