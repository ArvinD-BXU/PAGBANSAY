import os

files = [
    'constants.py', 
    'database.py', 
    'components.py', 
    'tab_registration.py', 
    'tab_records.py', 
    'tab_analytics.py', 
    'main.py'
]

output_file = 'barangay.txt'

with open(output_file, 'w', encoding='utf-8') as outfile:
    for filename in files:
        if os.path.exists(filename):
            outfile.write(f"### FILE: {filename} ###\n")
            with open(filename, 'r', encoding='utf-8') as infile:
                outfile.write(infile.read())
            outfile.write(f"\n### END: {filename} ###\n\n")

print(f"Successfully consolidated {len(files)} files into {output_file}")
