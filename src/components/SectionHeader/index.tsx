import React from 'react'
import styles from './styles.module.css'

type Props = {
  title: React.ReactNode
  subtitle?: React.ReactNode
  align?: 'center' | 'left'
}

export default function SectionHeader({ title, subtitle, align = 'center' }: Props) {
  return (
    <header className={`${styles.header} ${align === 'left' ? styles.left : styles.center}`}>
      <h2 className={styles.title}>{title}</h2>
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
    </header>
  )
}
