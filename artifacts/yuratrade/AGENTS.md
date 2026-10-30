# Project execution notes

6. **Brand-asset pass:** Start the brand-asset work and continue with the final verification without waiting for it. Never `wait_tasks`; never `get_task_output`. The task may create `/workspace/.grok/og-pending`; treat that marker as active for 10 minutes only.
7. Continue the final verification and report any remaining blocker.
