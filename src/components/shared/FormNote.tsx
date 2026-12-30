/**
 * The one line above a form that already has figures in it. `filled`: they
 * came from setup or another tool. `restored`: they are what you typed here.
 */
export default function FormNote({ restored = false, filled = false }: { restored?: boolean; filled?: boolean }) {
  if (!restored && !filled) return null
  return (
    <p className="form-note">
      {filled ? 'Filled in from your numbers. Change anything.' : 'Your last figures are still here. Change anything.'}
    </p>
  )
}
