import ink from '@/assets/lockup.svg?inline';
import reversed from '@/assets/lockup-reverse.svg?inline';

export function Brand({ reverse = false }: { reverse?: boolean }) {
  return <img className="customs-brand" src={reverse ? reversed : ink}
    alt="梗海关 Context Customs" width="418" height="130" draggable={false}/>;
}
