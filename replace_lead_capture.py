import sys

def replace_lead_capture(filepath):
    with open(filepath, 'r') as f:
        lines = f.readlines()
    
    # Find start: the Lead Capture comment
    start_idx = None
    for i, line in enumerate(lines):
        if '{/* Lead Capture / Contact Section */}' in line:
            start_idx = i
            break
    
    if start_idx is None:
        print(f"{filepath}: No Lead Capture section found")
        return False
    
    # Find end: find the </div> that closes the booking div (indent 8)
    end_idx = None
    for i in range(start_idx, len(lines)):
        stripped = lines[i].strip()
        if stripped == '</div>':
            leading = len(lines[i]) - len(lines[i].lstrip())
            if leading == 8:
                end_idx = i
                break
    
    if end_idx is None:
        print(f"{filepath}: Could not find end of Lead Capture section")
        return False
    
    # Check if SpecialBookingInquiry follows right after
    sb_after = False
    remove_end = end_idx + 1
    for i in range(end_idx + 1, min(end_idx + 10, len(lines))):
        if 'SpecialBookingInquiry' in lines[i]:
            sb_after = True
            # Find the closing of this JSX element
            for j in range(i, min(i + 10, len(lines))):
                remove_end = j + 1
                if '/>' in lines[j]:
                    break
            break
    
    indent = ' ' * 8
    replacement = (
        f'{indent}<SpecialBookingInquiry\n'
        f'{indent}  experienceId={{data.id}}\n'
        f'{indent}  experienceTitle={{data.title}}\n'
        f'{indent}  city={{data.city ?? \'\'}}\n'
        f'{indent}  experienceSlug={{data.slug}}\n'
        f'{indent}/>\n'
    )
    
    new_lines = lines[:start_idx] + [replacement] + lines[remove_end:]
    
    with open(filepath, 'w') as f:
        f.writelines(new_lines)
    
    print(f"{filepath}: Replaced lines {start_idx+1}-{remove_end} with SpecialBookingInquiry (sb_after={sb_after})")
    return True

if __name__ == '__main__':
    filepath = sys.argv[1]
    replace_lead_capture(filepath)
