import { useEffect, useRef } from 'react';
import { observeSectionReveal } from '../motion/anime.js';

export default function SectionReveal({ children, className = '', as: Tag = 'section', id }) {
  const ref = useRef(null);

  useEffect(() => observeSectionReveal(ref.current), []);

  return (
    <Tag ref={ref} id={id} className={className}>
      {children}
    </Tag>
  );
}
