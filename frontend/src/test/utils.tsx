import React, { ReactNode } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { CurrencyProvider } from '../contexts/CurrencyContext';
import { CartProvider } from '../contexts/CartContext';
import { vi } from 'vitest';

vi.mock('../services/publicApi', () => ({
  flushPendingSubmissions: vi.fn(),
  submitSupportTicket: vi.fn(),
}));

// Test wrapper with all providers
// eslint-disable-next-line react-refresh/only-export-components
const AllProviders: React.FC<{ children: ReactNode }> = ({ children }) => (
  <CurrencyProvider>
    <CartProvider>
      <BrowserRouter>{children}</BrowserRouter>
    </CartProvider>
  </CurrencyProvider>
);

// Custom render function that includes all providers
export const renderWithProviders = (ui: ReactNode, options?: Omit<RenderOptions, 'wrapper'>) =>
  render(ui, { wrapper: AllProviders, ...options });

// Re-export everything from testing-library/react
// eslint-disable-next-line react-refresh/only-export-components
export * from '@testing-library/react';
