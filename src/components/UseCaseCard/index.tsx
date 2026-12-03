import React from 'react'

type Props = {
  title: string
  description: string
  icon: React.ReactNode
}

export default function UseCaseCard({ title, description, icon }: Props) {
  return (
    <div className="home-card h-full p-7">
      <span className="home-card-icon">{icon}</span>
      <h3 className="home-card-title">{title}</h3>
      <p className="home-card-text">{description}</p>
    </div>
  )
}
