import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:rounded-none group-[.toaster]:bg-ink group-[.toaster]:text-white group-[.toaster]:border-ink group-[.toaster]:shadow-[0_8px_24px_rgba(0,0,0,0.12)] group-[.toaster]:font-sans group-[.toaster]:text-[14px]",
          description: "group-[.toast]:text-white/70",
          actionButton: "group-[.toast]:rounded-none group-[.toast]:bg-white group-[.toast]:text-ink",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
