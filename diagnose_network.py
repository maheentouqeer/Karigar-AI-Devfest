import socket
import sys

def check_port(host, port):
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(2)
    result = sock.connect_ex((host, port))
    if result == 0:
        print(f"✅ Success: Port {port} is OPEN on {host}")
    else:
        print(f"❌ Error: Port {port} is CLOSED on {host}")
    sock.close()

if __name__ == "__main__":
    local_ip = "192.168.0.113" # Your laptop IP
    print(f"Testing connectivity on {local_ip}...")
    
    # Check Backend
    check_port(local_ip, 8000)
    
    # Check Metro Bundler
    check_port(local_ip, 8081)
    
    print("\nIf Port 8000 is open but your phone still says 'Unreachable':")
    print("1. Your router (MTLINK) might have 'AP Isolation' enabled (common in guest/office networks).")
    print("2. Use your phone's HOTSPOT to connect your laptop instead.")
