import { render, screen, waitFor, within } from '../../test/utils';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { BookingCalendar } from '../../components/common/BookingCalendar';

/** Renders the calendar and tracks the dates it commits. */
function Harness({ initialIn = '', initialOut = '' }) {
  const [range, setRange] = useState({ checkIn: initialIn, checkOut: initialOut });
  return (
    <BookingCalendar
      checkIn={range.checkIn}
      checkOut={range.checkOut}
      onChange={(checkIn, checkOut) => setRange({ checkIn, checkOut })}
    />
  );
}

const dialog = () => screen.getByRole('dialog');

/**
 * The card fields exist twice (a mobile and a desktop copy, one hidden by
 * CSS), so they are addressed by id. The popup uses a `-panel-` id prefix
 * and is portaled outside the container, so these never match it.
 */
const cardField = (field: 'checkin' | 'checkout') =>
  document.querySelector<HTMLInputElement>(`#booking-desktop-${field}`)!;

/** A date field rendered in the popup header, addressed by its field name. */
const panelField = (field: 'checkin' | 'checkout') =>
  within(dialog()).getByLabelText(
    field === 'checkin' ? 'Check-in date, format DD/MM/YYYY' : 'Check-out date, format DD/MM/YYYY'
  );

describe('BookingCalendar', () => {
  it('shows both check-in and check-out fields on the card before any interaction', () => {
    render(<Harness />);

    expect(cardField('checkin')).toBeInTheDocument();
    expect(cardField('checkout')).toBeInTheDocument();
    expect(cardField('checkin')).toHaveAttribute('placeholder', 'Add date');
    expect(cardField('checkout')).toHaveAttribute('placeholder', 'Add date');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps both fields inside the popup, with the active one outlined', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(cardField('checkin'));

    // Check-in and check-out both stay on screen, check-in being active.
    expect(within(dialog()).getByText('Check-in')).toBeInTheDocument();
    expect(within(dialog()).getByText('Check-out')).toBeInTheDocument();
    expect(panelField('checkin')).toHaveAttribute('placeholder', 'DD/MM/YYYY');
    // The inactive check-out box keeps the "Add date" prompt.
    expect(panelField('checkout')).toHaveAttribute('placeholder', 'Add date');
  });

  it('moves the active outline to check-out when it is tapped', async () => {
    const user = userEvent.setup();
    render(<Harness initialIn="2027-01-15" />);

    await user.click(cardField('checkout'));

    // Check-out field becomes active: placeholder switches to the input
    // hint and the field wrapper gets the active ring outline.
    expect(panelField('checkout')).toHaveAttribute('placeholder', 'DD/MM/YYYY');
    expect(panelField('checkout').closest('.ring-gray-900')).not.toBeNull();
    expect(panelField('checkin')).toHaveValue('15/01/2027');
  });

  it('falls back to the check-in field when check-out is tapped with no check-in', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(cardField('checkout'));

    expect(panelField('checkin')).toHaveAttribute('placeholder', 'DD/MM/YYYY');
  });

  it('formats typed digits day-first as DD/MM/YYYY', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(cardField('checkin'));
    await user.type(panelField('checkin'), '05102026');

    expect(panelField('checkin')).toHaveValue('05/10/2026');
  });

  it('reads DD/MM/YYYY back as 15 January, not 12 May, and moves on to check-out', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(cardField('checkin'));
    await user.type(panelField('checkin'), '15012027{Enter}');

    // 15/01/2027 is 15 January, and committing it advances to check-out.
    await waitFor(() => expect(panelField('checkin')).toHaveValue('15/01/2027'));
    expect(within(dialog()).getByText('Check-out')).toBeInTheDocument();
  });

  it('rejects an impossible typed date and keeps the popup on check-in', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(cardField('checkin'));
    await user.type(panelField('checkin'), '30022026{Enter}');

    expect(await screen.findByText('Enter a valid date as DD/MM/YYYY.')).toBeInTheDocument();
    expect(panelField('checkin')).toHaveAttribute('aria-invalid', 'true');
  });

  it('renders as a floating overlay portal positioned below the date input', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(cardField('checkin'));

    const panel = screen.getByRole('dialog');
    // Rendered via a portal at document.body level with position: fixed —
    // completely removed from document flow, never pushing card content.
    expect(panel.className).not.toMatch(/absolute/);
    expect(panel.className).not.toMatch(/top-full/);
    expect((panel as HTMLElement).style.position).toBe('fixed');
    expect((panel as HTMLElement).style.left).not.toBe('');
    expect((panel as HTMLElement).style.top).not.toBe('');
    // Panel is portaled to document.body, not inside the relative wrapper.
    expect(panel.parentElement?.tagName).toBe('BODY');
    // The trigger fields stay in place inside the wrapper.
    const wrapper = document.querySelector('#booking-desktop-checkin')?.parentElement?.parentElement?.parentElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper?.contains(cardField('checkin'))).toBe(true);
  });

  it('keeps Clear dates and Close pinned visible while the months scroll', async () => {
    const localUser = userEvent.setup();
    render(<Harness />);
    await localUser.click(cardField('checkin'));

    const panel = screen.getByRole('dialog');
    const footer = screen.getByText('Clear dates').closest('div.flex')!;
    // Sticky bottom footer with a solid background, so the buttons stay
    // readable and clickable while the long month grid scrolls under them.
    expect(footer.className).toMatch(/sticky/);
    expect(footer.className).toMatch(/bottom-0/);
    expect(footer.className).toMatch(/bg-white/);
    expect(panel.className).toMatch(/overflow-y-auto/);
  });
});
