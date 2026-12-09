import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/global.css';
import { applyDisplay } from './display';
import { SpecimenApp } from './SpecimenApp';

applyDisplay(window.location.search);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SpecimenApp />
  </StrictMode>,
);
