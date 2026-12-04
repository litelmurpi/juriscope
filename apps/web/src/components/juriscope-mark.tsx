export default function JuriscopeMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" width={size} height={size} style={{ width: size, height: size }} viewBox="16 16 224 224" fill="none">
      <path fill="currentColor" stroke="none" d="M42 39H124V99L100 123V202H42A10 10 0 0 1 32 192V49A10 10 0 0 1 42 39ZM214 217H132V143L156 119V54H214A10 10 0 0 1 224 64V207A10 10 0 0 1 214 217Z" />
    </svg>
  );
}
