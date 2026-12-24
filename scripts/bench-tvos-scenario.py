import logging
import time
from typing import Any, Dict, Optional, Union

supportAppiumOptions: bool = True
try:
    from appium.webdriver.webdriver import AppiumOptions
except ImportError:
    supportAppiumOptions = False

from appium import webdriver

appium_url: str = "http://127.0.0.1"
options: Optional[Union[Dict[str, Any], "AppiumOptions"]] = None
logger = logging.getLogger(__name__)
WAIT_S: int = 50


class TestRunner:
    def __init__(self, device_serial_number: str, port: int):
        self.__driver: Optional[webdriver.webdriver.WebDriver] = None
        _capabilities: Dict[str, Any] = {
            "platformName": "Kepler",
            "appium:automationName": "automation-toolkit/JSON-RPC",
            "kepler:device": f"vda://{device_serial_number}",
            "kepler:jsonRPCPort": 8383,
            "newCommandTimeout": 500,
            "appium:deviceName": device_serial_number,
        }
        self.appium_url = f"{appium_url}:{port}"
        if supportAppiumOptions:
            self.__driver = webdriver.Remote(
                self.appium_url,
                options=AppiumOptions().load_capabilities(_capabilities),
            )
        else:
            self.__driver = webdriver.Remote(self.appium_url, _capabilities)

    def prep(self) -> None:
        time.sleep(2)

    def run(self) -> None:
        time.sleep(WAIT_S)
