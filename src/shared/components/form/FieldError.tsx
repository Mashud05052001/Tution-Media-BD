import './form.css'

/** The line under a field that says what is wrong with it. */
export default function FieldError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p className="ferr" role="alert">
      {message}
    </p>
  )
}
